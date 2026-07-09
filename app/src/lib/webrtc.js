// ─── WebRTC peer mesh manager (perfect negotiation) ──────────────────────────
//
// PREVIOUS BUG (root cause of "video never crosses" with two real browsers):
// in GD rooms BOTH clients dialed each other simultaneously. Each created an
// offer; when the other side's offer arrived while we were in `have-local-offer`,
// setRemoteDescription(offer) threw (glare collision) → both connections died →
// everyone saw avatars instead of video.
//
// FIX: the W3C "perfect negotiation" pattern. Each pair deterministically has
// one polite peer (higher userId) and one impolite peer. On offer collision the
// impolite peer ignores the incoming offer; the polite peer rolls back and
// answers. Glare becomes impossible, and renegotiation (turning the camera on
// AFTER the connection exists) just works via onnegotiationneeded.
//
// Also: when a client has no camera/mic at join, we add recvonly transceivers
// so the connection still establishes — enabling media later upgrades the
// existing transceivers (replaceTrack + direction change → auto renegotiation).
// ─────────────────────────────────────────────────────────────────────────────

const STUN_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

// TURN relay — REQUIRED for users behind symmetric/carrier-grade NAT (very
// common on Indian ISPs and mobile data): without it the SDP handshake
// succeeds ("LIVE") but no media ever flows — black tile, no audio.
// Default: Open Relay (Metered's free public TURN). Override with your own
// via env (VITE_TURN_URL=turn:host:3478, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL)
// for guaranteed capacity before real launch.
const TURN_SERVERS = import.meta.env.VITE_TURN_URL
  ? [{
      urls: import.meta.env.VITE_TURN_URL,
      username: import.meta.env.VITE_TURN_USERNAME || "",
      credential: import.meta.env.VITE_TURN_CREDENTIAL || "",
    }]
  : [
      { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
      { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
      // TCP fallback punches through the strictest firewalls/proxies.
      { urls: "turn:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" },
    ];

const ICE_SERVERS = [...STUN_SERVERS, ...TURN_SERVERS];

export class PeerMesh {
  constructor({ selfId, localStream, sendSignal, onRemoteStream, onPeerClose, onPeerState }) {
    this.selfId = selfId;
    this.localStream = localStream;
    this.sendSignal = sendSignal;          // (toUserId, type, payload) => Promise
    this.onRemoteStream = onRemoteStream;  // (peerId, MediaStream) => void
    this.onPeerClose = onPeerClose;        // (peerId) => void
    this.onPeerState = onPeerState;        // (peerId, connectionState) => void
    this.peers = new Map();                // peerId -> RTCPeerConnection
    this.neg = new Map();                  // peerId -> { makingOffer, ignoreOffer, polite }
  }

  /** Ensure a connection to a remote peer exists. Safe for BOTH sides to call. */
  async dial(peerId) {
    if (peerId === this.selfId || this.peers.has(peerId)) return;
    this._makePc(peerId);
    // onnegotiationneeded fires automatically (transceivers always exist) and
    // sends the offer — no manual createOffer, so glare handling stays correct.
  }

  /** Tear down and re-establish a connection that never came up. */
  async redial(peerId) {
    if (peerId === this.selfId) return;
    const pc = this.peers.get(peerId);
    if (pc && (pc.connectionState === "connected" || pc.connectionState === "connecting")) return;
    this.close(peerId);
    await this.dial(peerId);
  }

  /** Handle an incoming signaling message (perfect-negotiation pattern). */
  async handleSignal({ type, fromUserId, payload }) {
    if (!fromUserId || fromUserId === this.selfId) return;
    let pc = this.peers.get(fromUserId);
    if (!pc) pc = this._makePc(fromUserId);
    const st = this.neg.get(fromUserId);

    try {
      if (type === "offer") {
        const collision = st.makingOffer || pc.signalingState !== "stable";
        st.ignoreOffer = !st.polite && collision;
        if (st.ignoreOffer) return; // impolite peer ignores; its own offer wins
        await pc.setRemoteDescription(payload); // polite peer: implicit rollback
        await this._flushCandidates(pc, st);
        await pc.setLocalDescription();         // create + set answer
        await this.sendSignal(fromUserId, "answer", this._desc(pc));
      } else if (type === "answer") {
        // STALE-ANSWER GUARD: with redial/recovery loops a connection can be
        // replaced while an answer from the previous negotiation is still in
        // flight. Applying it in "stable" throws and poisons the connection —
        // only accept an answer while we actually have an offer outstanding.
        if (pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(payload);
        await this._flushCandidates(pc, st);
      } else if (type === "ice" && payload) {
        // EARLY-CANDIDATE QUEUE: candidates routinely arrive before the
        // offer/answer they belong to. Applying them with no remote
        // description throws and LOSES the candidate — often leaving the
        // connection unable to find any working network path. Buffer them
        // and flush right after the remote description is set.
        if (!pc.remoteDescription) {
          st.pendingCandidates.push(payload);
          return;
        }
        try {
          await pc.addIceCandidate(payload);
        } catch (e) {
          if (!st.ignoreOffer) console.warn("addIceCandidate failed", e);
        }
      }
    } catch (e) {
      console.warn(`signal(${type}) from ${fromUserId} failed:`, e);
    }
  }

  async _flushCandidates(pc, st) {
    const queued = st.pendingCandidates.splice(0);
    for (const c of queued) {
      try { await pc.addIceCandidate(c); }
      catch (e) { if (!st.ignoreOffer) console.warn("queued addIceCandidate failed", e); }
    }
  }

  close(peerId) {
    const pc = this.peers.get(peerId);
    if (pc) {
      try { pc.close(); } catch {}
      this.peers.delete(peerId);
      this.neg.delete(peerId);
      this.onPeerClose?.(peerId);
    }
  }

  closeAll() {
    for (const id of [...this.peers.keys()]) this.close(id);
  }

  /**
   * Swap/upgrade local tracks on every connection (camera/mic toggled or
   * acquired late). Uses replaceTrack on the existing transceivers so the
   * browser auto-renegotiates — the remote side starts receiving immediately.
   */
  async updateLocalStream(stream) {
    this.localStream = stream;
    for (const pc of this.peers.values()) {
      for (const kind of ["audio", "video"]) {
        const track = stream?.getTracks().find((t) => t.kind === kind) || null;
        const tr = pc.getTransceivers().find((t) => t.receiver?.track?.kind === kind);
        if (tr) {
          try {
            await tr.sender.replaceTrack(track);
            if (track && tr.direction !== "sendrecv") tr.direction = "sendrecv";
          } catch (e) { console.warn("replaceTrack failed", e); }
        } else if (track) {
          try { pc.addTrack(track, stream); } catch {}
        }
      }
    }
  }

  /**
   * Hard-set enabled on the tracks the RTP senders are ACTUALLY transmitting.
   * Muting only the local MediaStream's tracks can miss the sender's track if
   * streams were re-acquired/merged — this guarantees outbound mute.
   */
  setTrackEnabled(kind, on) {
    for (const pc of this.peers.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === kind) sender.track.enabled = on;
      }
    }
  }

  /* ─────────────── private ─────────────── */

  _desc(pc) {
    const d = pc.localDescription;
    return d?.toJSON ? d.toJSON() : { type: d.type, sdp: d.sdp };
  }

  _makePc(peerId) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    // Higher id = polite (rolls back on collision). Deterministic per pair.
    const st = { makingOffer: false, ignoreOffer: false, polite: this.selfId > peerId, pendingCandidates: [] };
    this.neg.set(peerId, st);

    // Attach local tracks; where we have none, add recvonly transceivers so the
    // SDP always has audio+video m-lines (connection works even camera-off).
    const stream = this.localStream;
    const audio = stream?.getAudioTracks()[0];
    const video = stream?.getVideoTracks()[0];
    if (audio) pc.addTrack(audio, stream); else pc.addTransceiver("audio", { direction: "recvonly" });
    if (video) pc.addTrack(video, stream); else pc.addTransceiver("video", { direction: "recvonly" });

    pc.onnegotiationneeded = async () => {
      try {
        st.makingOffer = true;
        await pc.setLocalDescription(); // implicit createOffer
        await this.sendSignal(peerId, "offer", this._desc(pc));
      } catch (e) {
        console.warn("negotiation failed", e);
      } finally {
        st.makingOffer = false;
      }
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSignal(peerId, "ice", e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      const remote = e.streams[0] || new MediaStream([e.track]);
      this.onRemoteStream?.(peerId, remote);
    };
    pc.onconnectionstatechange = () => {
      this.onPeerState?.(peerId, pc.connectionState);
      // "disconnected" can self-heal — only tear down on terminal states.
      if (["closed", "failed"].includes(pc.connectionState)) this.close(peerId);
    };

    this.peers.set(peerId, pc);
    return pc;
  }
}

/** Request camera + microphone from the browser. Returns MediaStream or throws. */
export async function getLocalMedia({ video = true, audio = true } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("getUserMedia not available — needs HTTPS or localhost");
  }
  return await navigator.mediaDevices.getUserMedia({ video, audio });
}
