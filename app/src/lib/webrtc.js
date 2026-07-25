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
  { urls: "stun:stun.cloudflare.com:3478" },
];

// ─── TURN configuration ───────────────────────────────────────────────────────
// TURN relay — REQUIRED for users behind symmetric/carrier-grade NAT (very
// common on Indian ISPs and mobile data): without it the SDP handshake
// succeeds ("LIVE") but no media ever flows — black tile, no audio.
//
// The previous default (openrelay.metered.ca, the free "Open Relay Project")
// has been SHUT DOWN — it resolves in DNS but allocations never succeed, which
// both removed our only relay path AND added ~10s of dead ICE-gathering delay
// to every call. Never ship a hardcoded free relay again; configure one of:
//
//   1. Static TURN credentials (any provider / self-hosted coturn):
//        VITE_TURN_URLS="turn:host:3478,turns:host:443?transport=tcp"
//        VITE_TURN_USERNAME=...  VITE_TURN_CREDENTIAL=...
//      (VITE_TURN_URL, singular, still works for backwards compatibility.)
//
//   2. Metered.ca dynamic credentials (free tier available at metered.ca):
//        VITE_METERED_DOMAIN="yourapp.metered.live"
//        VITE_METERED_API_KEY=...
//      Fresh relay credentials are fetched at runtime from Metered's REST API.
//
// With neither configured we fall back to STUN-only: same-network and
// non-symmetric-NAT calls still connect, but strict-NAT pairs won't.
const staticTurnServers = () => {
  const urls = (import.meta.env.VITE_TURN_URLS || import.meta.env.VITE_TURN_URL || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (urls.length === 0) return [];
  return [{
    urls,
    username: import.meta.env.VITE_TURN_USERNAME || "",
    credential: import.meta.env.VITE_TURN_CREDENTIAL || "",
  }];
};

async function fetchMeteredIceServers() {
  const domain = import.meta.env.VITE_METERED_DOMAIN;
  const apiKey = import.meta.env.VITE_METERED_API_KEY;
  if (!domain || !apiKey) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(
      `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`,
      { signal: ctrl.signal }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const servers = await res.json();
    return Array.isArray(servers) && servers.length ? servers : null;
  } catch (e) {
    console.warn("TURN credential fetch failed — continuing with STUN/static TURN only:", e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let iceServersPromise = null;
let iceServersFetchedAt = 0;
const ICE_CACHE_TTL_MS = 30 * 60 * 1000; // Metered creds default to multi-hour TTLs

/**
 * Resolve the full ICE server list (STUN + configured TURN). Cached across
 * calls so joining a room doesn't refetch credentials every time; refreshed
 * after 30 minutes so long-lived tabs don't hold expired relay credentials.
 * NEVER rejects — worst case returns STUN-only.
 */
export function getIceServers() {
  const now = Date.now();
  if (iceServersPromise && now - iceServersFetchedAt < ICE_CACHE_TTL_MS) return iceServersPromise;
  iceServersFetchedAt = now;
  iceServersPromise = (async () => {
    const dynamic = await fetchMeteredIceServers();
    const servers = dynamic
      ? [...STUN_SERVERS, ...dynamic]
      : [...STUN_SERVERS, ...staticTurnServers()];
    relayAvailable = containsRelay(servers);
    if (!relayAvailable) {
      // Loud on purpose. Running relay-less is a deployment fault, not a
      // degraded mode: the handshake still reports LIVE and no media ever
      // flows, so without this the only symptom is a silent black tile.
      console.error(
        "[webrtc] No TURN relay configured — calls will fail for anyone behind " +
        "symmetric or carrier-grade NAT, which is common on Indian ISPs and mobile " +
        "data. Set VITE_TURN_URLS + VITE_TURN_USERNAME + VITE_TURN_CREDENTIAL, or " +
        "VITE_METERED_DOMAIN + VITE_METERED_API_KEY."
      );
    }
    return servers;
  })();
  return iceServersPromise;
}

/** True when the resolved ICE list includes a relay. Meaningful after getIceServers(). */
let relayAvailable = false;

export function hasTurnRelay() {
  return relayAvailable;
}

function containsRelay(servers) {
  return servers.some((s) => {
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    return urls.some((u) => typeof u === "string" && /^turns?:/i.test(u));
  });
}

export class PeerMesh {
  constructor({ selfId, localStream, sendSignal, onRemoteStream, onPeerClose, onPeerState, iceServers }) {
    this.selfId = selfId;
    this.localStream = localStream;
    this.sendSignal = sendSignal;          // (toUserId, type, payload) => Promise
    this.onRemoteStream = onRemoteStream;  // (peerId, MediaStream) => void
    this.onPeerClose = onPeerClose;        // (peerId) => void
    this.onPeerState = onPeerState;        // (peerId, connectionState) => void
    this.iceServers = iceServers || STUN_SERVERS; // resolved via getIceServers()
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

  /**
   * Swap the OUTGOING video track on every peer connection via replaceTrack —
   * used by screen share to switch camera↔screen and back with NO
   * renegotiation, so the call is never interrupted. `track` may be a screen
   * track, a camera track (to restore), or null (send nothing). The video
   * transceiver always exists (added at connect time even when the camera was
   * off), so the swap works whether or not a camera was ever on.
   */
  async replaceOutgoingVideo(track) {
    for (const pc of this.peers.values()) {
      const tr = pc.getTransceivers().find((t) =>
        t.sender?.track?.kind === "video" || t.receiver?.track?.kind === "video");
      const sender = tr?.sender || pc.getSenders().find((s) => s.track?.kind === "video");
      if (!sender) continue;
      try {
        await sender.replaceTrack(track);
        if (track && tr && tr.direction !== "sendrecv") tr.direction = "sendrecv";
      } catch (e) {
        console.warn("replaceOutgoingVideo failed", e);
      }
    }
  }

  /* ─────────────── private ─────────────── */

  _desc(pc) {
    const d = pc.localDescription;
    return d?.toJSON ? d.toJSON() : { type: d.type, sdp: d.sdp };
  }

  _makePc(peerId) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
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
