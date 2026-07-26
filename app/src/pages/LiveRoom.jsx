import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { cn } from "@/lib/cn";
import { useConfirm } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { subscribe, publish, connectStomp } from "@/lib/stomp";
import { useAuth } from "@/lib/auth";
import { PeerMesh, getLocalMedia, getIceServers, hasTurnRelay } from "@/lib/webrtc";
import { CollabCodeEditor } from "@/components/room/CollabCodeEditor";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";

const TABS = ["chat", "notes"];

const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

// roomCode may arrive prefixed (e.g. "s123") — extract the numeric session id.
const parseSessionId = (raw) => {
  if (!raw) return null;
  const m = String(raw).match(/\d+/);
  return m ? Number(m[0]) : null;
};

export const LiveRoom = () => {
  const { roomCode } = useParams();
  const nav = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const confirmDialog = useConfirm();
  // Opponent info passed from the match screen (stranger match) or booking flow.
  const passedOpponent = location.state || {};
  // Prefer the numeric session id passed via navigation state; fall back to
  // parsing the URL (works only if the URL itself is the numeric id).
  const sessionId = passedOpponent.sessionId || parseSessionId(roomCode);

  const [elapsed, setElapsed] = useState(0);
  const [view, setView] = useState("video");
  const [mic, setMic] = useState(false);
  const [cam, setCam] = useState(false);
  const [tab, setTab] = useState("chat");
  // Docked open on desktop as before. On narrow screens the panel overlays the
  // video, so it starts closed and the toolbar's Panel button opens it.
  const [panelOpen, setPanelOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth >= 1024
  );
  const [code, setCode] = useState("");
  const [chat, setChat] = useState([]);
  const [msg, setMsg] = useState("");
  // Set once the first history fetch has answered. Gates the unread counter so
  // messages sent before we joined don't arrive pre-badged.
  const [chatLoaded, setChatLoaded] = useState(false);
  const [session, setSession] = useState(null);
  // Notes survive tab switches AND accidental reloads: the textarea used to be
  // uncontrolled, so switching to Code/Chat unmounted it and erased everything.
  // Keyed per session; cleared only when the session actually ends.
  const notesKey = `ia.notes.${sessionId || roomCode}`;
  const [notes, setNotes] = useState(() => {
    try { return sessionStorage.getItem(notesKey) || ""; } catch { return ""; }
  });
  const updateNotes = (value) => {
    setNotes(value);
    try { sessionStorage.setItem(notesKey, value); } catch { /* storage full/blocked */ }
  };
  const clearNotes = () => {
    try { sessionStorage.removeItem(notesKey); } catch {}
  };
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [connError, setConnError] = useState(null);
  const [acquiring, setAcquiring] = useState(false);
  // Peer presence/camera state — lets the UI distinguish "hasn't joined yet"
  // from "joined with camera off" (otherwise the peer with no camera leaves
  // the other side on "Waiting…" forever, and a disabled camera shows as a
  // black tile instead of an avatar).
  const [peerConnected, setPeerConnected] = useState(false);
  const [remoteCamOn, setRemoteCamOn] = useState(true);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false); // autoplay blocked
  // Screen share — PROFESSIONAL sessions only. `screenSharing` is our outgoing
  // share; `remoteSharing` reflects the peer's (so the layout uses object-contain).
  const [screenSharing, setScreenSharing] = useState(false);
  const [remoteSharing, setRemoteSharing] = useState(false);
  const screenStreamRef = useRef(null);

  const localStreamRef = useRef(null);
  const counterpartIdRef = useRef(null);
  const meshRef = useRef(null);
  const chatEndRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remotePipRef = useRef(null);   // small remote tile shown in code view
  const remoteAudioRef = useRef(null); // ALWAYS-mounted audio sink for the peer
  const byeSentRef = useRef(false);    // send the leave signal at most once
  const remoteLeftRef = useRef(false); // ignore late signals after the peer left
  const wasConnectedRef = useRef(false); // peer reached "connected" at least once
  const dropTimerRef = useRef(null);   // grace timer before declaring the peer gone
  const codeEchoRef = useRef(false); // suppress re-broadcast of inbound code

  // ── Timer ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // ── Join: load session, connect STOMP, set up chat + WebRTC + code sync ─────
  useEffect(() => {
    if (!sessionId) { setConnError("Invalid room."); return; }
    let cancelled = false;
    let unsubChat, unsubSignal, unsubCode;

    (async () => {
      try {
        // Session detail (participant names / counterpart id). Authorization
        // gate: a 403/404 means this account is NOT a participant — stop HERE,
        // before turning on camera/mic or subscribing to any room topic.
        // (Previously the error was swallowed and media/STOMP setup proceeded
        // anyway, with the failure only surfacing from the retry poll seconds
        // later.) Other failures (server waking up, network blip) fall through
        // as detail=null: proceed, and let the retry poll fill the session in —
        // that path is what makes "waiter navigates before session commit" work.
        let detail = null;
        try {
          detail = await api.get(`/api/sessions/${sessionId}`);
        } catch (e) {
          if (e?.status === 403 || e?.status === 404) {
            if (!cancelled) setConnError("Couldn't load this session for your account — make sure you opened it from the window that got matched.");
            return;
          }
        }
        if (cancelled) return;
        if (detail) setSession(detail);

        // Optional media — don't block on denial
        try {
          const stream = await getLocalMedia({ video: true, audio: true });
          if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          localStreamRef.current = stream;
          setLocalStream(stream);
          setCam(true); setMic(true);
        } catch {
          /* chat-only; buttons can request media later */
        }

        await connectStomp();
        if (cancelled) return;

        // Determine the counterpart user id for the 1-on-1 peer connection.
        // Stranger sessions have NO professional — the other party is the
        // developer or the strangerOpponent. Prefer the id passed from the match.
        let counterpartId = passedOpponent.opponentUserId || null;
        if (!counterpartId && detail) {
          if (detail.developerId === user?.id) {
            counterpartId = detail.strangerOpponentId || detail.professionalId;
          } else if (detail.strangerOpponentId === user?.id || detail.professionalId === user?.id) {
            counterpartId = detail.developerId;
          } else {
            counterpartId = detail.strangerOpponentId || detail.professionalId || detail.developerId;
          }
        }

        counterpartIdRef.current = counterpartId;

        // Resolve ICE servers (may fetch TURN credentials) BEFORE the mesh
        // exists — without a live relay, strict-NAT pairs never pass media.
        const iceServers = await getIceServers();
        if (cancelled) return;

        // Exposed for live debugging/support (read-only inspection).
        window.__mesh = meshRef.current = new PeerMesh({
          selfId: user?.id,
          localStream: localStreamRef.current,
          iceServers,
          sendSignal: async (toUserId, type, payload) =>
            publish(`/app/sessions/${sessionId}/signal`, { type, toUserId, payload }),
          onRemoteStream: (peerId, stream) => setRemoteStream(stream),
          onPeerClose: () => { setRemoteStream(null); setPeerConnected(false); },
          onPeerState: (peerId, state) => {
            const connected = state === "connected";
            setPeerConnected(connected);
            if (connected) {
              wasConnectedRef.current = true;
              clearTimeout(dropTimerRef.current);
              // Tell the peer our camera + mic state once the connection is live.
              sendCamState(!!localStreamRef.current?.getVideoTracks().some((t) => t.enabled));
              sendMicState(!!localStreamRef.current?.getAudioTracks().some((t) => t.enabled));
            } else if (wasConnectedRef.current
                       && ["disconnected", "failed", "closed"].includes(state)) {
              // The peer vanished without a "bye" (killed tab, lost network,
              // closed laptop). Give ICE a short grace window to self-heal,
              // then end the call on this side too.
              clearTimeout(dropTimerRef.current);
              dropTimerRef.current = setTimeout(() => {
                const pc = meshRef.current?.peers?.get(peerId);
                if (!pc || pc.connectionState !== "connected") handleRemoteLeft();
              }, 5000);
            }
          },
        });

        unsubChat = await subscribe(`/topic/sessions/${sessionId}`, (m) => {
          if (m.fromUserId === user?.id) return; // own messages are echoed locally
          setChat((arr) => [...arr, { from: "remote", name: m.fromName, text: m.body, seq: `t-${m.sentAt}-${m.fromUserId}` }]);
        });

        unsubSignal = await subscribe(`/user/queue/sessions/${sessionId}/signal`, (sig) => {
          if (sig?.type === "cam") { setRemoteCamOn(!!sig.payload?.on); return; }
          if (sig?.type === "mic") { setRemoteMicOn(!!sig.payload?.on); return; }
          if (sig?.type === "screen") { setRemoteSharing(!!sig.payload?.on); return; }
          if (sig?.type === "bye") { handleRemoteLeft(); return; }
          if (sig?.type === "ready") {
            // The peer just finished subscribing (possibly after a slow
            // camera-permission prompt). Any offer sent before that was lost —
            // dial again now that both signal queues are live.
            const cid = counterpartIdRef.current || sig.fromUserId;
            if (cid) meshRef.current?.redial(cid).catch(() => {});
            return;
          }
          meshRef.current?.handleSignal(sig);
        });

        unsubCode = await subscribe(`/topic/sessions/${sessionId}/code`, (payload) => {
          if (payload.fromUserId === user?.id) return;
          codeEchoRef.current = true; // mark inbound so onChange doesn't rebroadcast
          setCode(payload.code ?? "");
        });

        // Announce that our signal queue is live. If the peer joined first,
        // its early offers were lost while we were still subscribing (e.g.
        // waiting on the first-visit camera-permission prompt) — this "ready"
        // ping makes it redial immediately instead of never connecting.
        if (counterpartId) {
          publish(`/app/sessions/${sessionId}/signal`, { type: "ready", toUserId: counterpartId, payload: {} }).catch(() => {});
        }

        // We're the offerer toward the counterpart (lower id dials to avoid glare).
        // The other peer may not have subscribed to its signal queue yet, so
        // re-dial until a connection comes up (window must outlast a slow
        // first-visit permission prompt on the other side).
        if (counterpartId && user?.id && user.id < counterpartId) {
          let attempts = 0;
          const tryDial = () => {
            if (cancelled || remoteLeftRef.current) return;
            const pc = meshRef.current?.peers?.get(counterpartId);
            if (pc?.connectionState === "connected") return; // done
            if (attempts >= 16) {
              // Only speak up when ICE actually gave up. Any other state at this
              // point usually means the other person simply hasn't joined yet,
              // and calling that a connection error would be wrong.
              if (pc?.connectionState === "failed") {
                setConnError(hasTurnRelay()
                  ? "Couldn't establish the video connection. Check your network and rejoin."
                  : "Couldn't establish the video connection. Your network needs a relay "
                    + "server, which isn't available right now — please contact support.");
              }
              return;
            }
            attempts += 1;
            meshRef.current?.redial(counterpartId).catch(() => {});
            setTimeout(tryDial, 2500);
          };
          tryDial();
        }
      } catch (e) {
        if (!cancelled) setConnError(e.message || "Couldn't join the room.");
      }
    })();

    return () => {
      cancelled = true;
      unsubChat?.(); unsubSignal?.(); unsubCode?.();
      meshRef.current?.closeAll();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [sessionId, user?.id]);

  // ── Attendance beacons ──────────────────────────────────────────────────────
  // join on entry, heartbeat every minute, leave on exit. This is the record
  // settlements are verified against for professional sessions — and the join
  // is the server-side payment gate (402 when the session isn't paid).
  useEffect(() => {
    if (!sessionId) return;
    let hb = null;
    let joined = false;
    (async () => {
      try {
        await api.post(`/api/sessions/${sessionId}/attendance/join`);
        joined = true;
        hb = setInterval(() => {
          api.post(`/api/sessions/${sessionId}/attendance/heartbeat`).catch(() => {});
        }, 60_000);
      } catch (e) {
        if (e?.status === 402) {
          setConnError("This session hasn't been paid for yet — complete the payment from My Sessions, then rejoin.");
        }
        /* other failures: attendance is best-effort, the room still works */
      }
    })();
    return () => {
      if (hb) clearInterval(hb);
      if (joined) api.post(`/api/sessions/${sessionId}/attendance/leave`).catch(() => {});
    };
  }, [sessionId]);

  // ── Session retry-poll ──────────────────────────────────────────────────────
  // The first detail fetch can race the session's creation (the waiter navigates
  // the instant the matcher fires). Without a retry the header stays
  // "Connecting…" forever and — worse — we never learn the counterpart's id, so
  // the WebRTC dial never happens. Retry until the session loads.
  useEffect(() => {
    if (!sessionId || session) return;
    let stopped = false;
    const id = setInterval(async () => {
      try {
        const d = await api.get(`/api/sessions/${sessionId}`);
        if (!stopped && d) { setSession(d); setConnError(null); }
      } catch (e) {
        // 403/404 = this account is not a participant — say so instead of
        // spinning on "Connecting…" forever.
        if (!stopped && (e.status === 403 || e.status === 404)) {
          setConnError("Couldn't load this session for your account — make sure you opened it from the window that got matched.");
        }
        /* other errors: transient — retry next tick */
      }
    }, 3000);
    return () => { stopped = true; clearInterval(id); };
  }, [sessionId, session]);

  // ── Chat history poll ──────────────────────────────────────────────────────
  // The server keeps the room's chat history (fed by both REST and STOMP
  // sends). Rebuilding from it every 4s guarantees both sides converge even if
  // a topic broadcast was missed; pending optimistic entries are preserved.
  useEffect(() => {
    if (!sessionId) return;
    let stopped = false;
    const tick = async () => {
      try {
        const entries = await api.get(`/api/sessions/${sessionId}/messages`);
        if (stopped || !Array.isArray(entries)) return;
        setChat((arr) => {
          const canonical = entries.map((e) => ({
            seq: e.seq,
            from: e.fromUserId === user?.id ? "self" : "remote",
            name: e.fromName,
            text: e.body,
          }));
          // Keep optimistic sends the server hasn't confirmed yet
          const pendingLeft = arr.filter(
            (m) => m.pending && !canonical.some((c) => c.from === "self" && c.text === m.text)
          );
          return [...canonical, ...pendingLeft];
        });
      } catch { /* transient */ }
      finally {
        // Arm the unread counter after the FIRST attempt whatever its outcome:
        // a history fetch that failed (server waking up) must not leave the
        // badge disabled for the rest of the session — STOMP still delivers.
        if (!stopped) setChatLoaded(true);
      }
    };
    tick();
    const id = setInterval(tick, 4000);
    return () => { stopped = true; clearInterval(id); };
  }, [sessionId, user?.id]);

  // Once the session is known, ensure we're dialing the right peer. Perfect
  // negotiation in PeerMesh makes it safe for BOTH sides to dial.
  useEffect(() => {
    if (!session || !user || !meshRef.current) return;
    let cid = passedOpponent.opponentUserId || null;
    if (!cid) {
      cid = session.developerId === user.id
        ? (session.strangerOpponentId || session.professionalId)
        : session.developerId;
    }
    if (cid) counterpartIdRef.current = cid;
    if (cid && !meshRef.current.peers.has(cid)) {
      meshRef.current.dial(cid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, user]);

  // ── Connection convergence loop ─────────────────────────────────────────────
  // Keep announcing "ready" until the peer connection is actually up. A single
  // ping is lost whenever the counterpart hasn't subscribed to its signal
  // queue yet (slow first-visit permission prompt, STOMP reconnect window);
  // repeating it until connected makes the handshake converge regardless of
  // who joined first or which early signals were dropped.
  useEffect(() => {
    if (peerConnected || remoteLeftRef.current || !sessionId) return;
    const ping = () => {
      const to = counterpartIdRef.current;
      if (!to) return;
      publish(`/app/sessions/${sessionId}/signal`, { type: "ready", toUserId: to, payload: {} }).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 4000);
    const stop = setTimeout(() => clearInterval(id), 90_000); // give up after 90s
    return () => { clearInterval(id); clearTimeout(stop); };
  }, [peerConnected, sessionId, session]);

  // Attach streams to <video> elements. Include `cam`/`view` so the stream is
  // re-attached when the <video> remounts (toggling camera or switching views),
  // otherwise the freshly-mounted element stays black.
  useEffect(() => {
    if (!localVideoRef.current) return;
    // While screen-sharing the self-tile previews the screen; otherwise the camera.
    const stream = screenSharing ? screenStreamRef.current : (cam ? localStream : null);
    if (stream) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play?.().catch(() => {});
    }
  }, [localStream, cam, view, screenSharing]);
  useEffect(() => {
    // AUDIO plays through a dedicated, always-mounted <audio> element — the
    // <video> only exists while the peer's camera is on, so tying audio to
    // it silenced the call whenever the camera was (or was believed) off.
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play?.()
        .then(() => setNeedsTapToPlay(false))
        .catch(() => setNeedsTapToPlay(true));
    }
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      // First-ever visits can hit the browser autoplay policy (no prior
      // media engagement) — surface a tap-to-play overlay instead of
      // leaving a silent black tile.
      remoteVideoRef.current.play?.()
        .catch(() => setNeedsTapToPlay(true));
    }
  }, [remoteStream, view, remoteCamOn, remoteSharing]);
  // Code-view PiP tile (muted — the main grid element carries the audio).
  useEffect(() => {
    if (view === "code" && remotePipRef.current && remoteStream) {
      remotePipRef.current.srcObject = remoteStream;
      remotePipRef.current.play?.().catch(() => {});
    }
  }, [remoteStream, view, remoteCamOn, remoteSharing]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat]);

  // ── Unread chat badge ───────────────────────────────────────────────────────
  // "Readable" means the panel is open AND showing chat — sitting on the Notes
  // tab is not seeing messages, so it still badges. Same hook as GDRoom.
  const chatVisible = panelOpen && tab === "chat";
  const unreadChat = useUnreadMessages({
    messages: chat,
    isOpen: chatVisible,
    isIncoming: (m) => m.from === "remote",
    ready: chatLoaded,
  });

  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  // ── Participants ─────────────────────────────────────────────────────────────
  const counterpart = useMemo(() => {
    // Prefer the opponent name passed from the match screen (stranger match) —
    // for stranger sessions both users are developers, so the session fields
    // don't identify the "other" person.
    if (passedOpponent.opponentName) {
      return {
        name: passedOpponent.opponentName,
        initials: initialsOf(passedOpponent.opponentName),
        role: passedOpponent.isStranger ? "Peer" : "Interviewer",
        avatarUrl: passedOpponent.opponentAvatarUrl,
      };
    }
    if (!session || !user) return { name: "Connecting…", initials: "··", role: "" };
    const iAmDev = session.developerId === user.id;
    // Stranger sessions store the other party as strangerOpponent*
    if (session.strangerOpponentId) {
      const otherName = iAmDev ? session.strangerOpponentName : session.developerName;
      return { name: otherName || "Peer", initials: initialsOf(otherName), role: "Peer" };
    }
    return iAmDev
      ? { name: session.professionalName || "Interviewer", initials: initialsOf(session.professionalName), role: "Interviewer" }
      : { name: session.developerName || "Candidate", initials: initialsOf(session.developerName), role: "Candidate" };
  }, [session, user, passedOpponent]);

  const myInitials = initialsOf(user?.name);

  // ── Media acquisition (on-demand) ────────────────────────────────────────────
  const acquireMedia = async ({ video = false, audio = false }) => {
    setAcquiring(true);
    try {
      const fresh = await getLocalMedia({ video, audio });
      const existing = localStreamRef.current;
      let merged = fresh;
      if (existing) {
        merged = new MediaStream();
        existing.getTracks().forEach((t) => {
          const replacing = (t.kind === "video" && video) || (t.kind === "audio" && audio);
          if (!replacing) merged.addTrack(t); else { try { t.stop(); } catch {} }
        });
        fresh.getTracks().forEach((t) => merged.addTrack(t));
      }
      localStreamRef.current = merged;
      setLocalStream(merged);
      await meshRef.current?.updateLocalStream?.(merged);
      return merged;
    } catch {
      setConnError(video ? "Couldn't access camera. Check browser permissions." : "Couldn't access microphone. Check browser permissions.");
      return null;
    } finally {
      setAcquiring(false);
    }
  };

  const toggleMic = async () => {
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    if (tracks.length === 0) {
      if (await acquireMedia({ audio: true })) { setMic(true); sendMicState(true); }
      return;
    }
    const next = !mic; setMic(next); tracks.forEach((t) => { t.enabled = next; });
    // Also force-set the tracks the peer connection is actually SENDING —
    // muting only the local stream missed the sender's track after a stream
    // re-acquire, leaving the user audible while showing "muted".
    meshRef.current?.setTrackEnabled?.("audio", next);
    sendMicState(next);
  };
  const toggleCam = async () => {
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    if (tracks.length === 0) {
      if (await acquireMedia({ video: true })) { setCam(true); sendCamState(true); }
      return;
    }
    const next = !cam; setCam(next); tracks.forEach((t) => { t.enabled = next; });
    meshRef.current?.setTrackEnabled?.("video", next);
    sendCamState(next);
  };

  // Tell the counterpart whether our camera/mic is on, over the existing
  // WebRTC signaling channel — so their UI shows an avatar instead of a black
  // tile, and a "muted" badge instead of silent confusion.
  const sendCamState = (on) => {
    const to = counterpartIdRef.current;
    if (!to || !sessionId) return;
    publish(`/app/sessions/${sessionId}/signal`, { type: "cam", toUserId: to, payload: { on } }).catch(() => {});
  };
  const sendMicState = (on) => {
    const to = counterpartIdRef.current;
    if (!to || !sessionId) return;
    publish(`/app/sessions/${sessionId}/signal`, { type: "mic", toUserId: to, payload: { on } }).catch(() => {});
  };
  const sendScreenState = (on) => {
    const to = counterpartIdRef.current;
    if (!to || !sessionId) return;
    publish(`/app/sessions/${sessionId}/signal`, { type: "screen", toUserId: to, payload: { on } }).catch(() => {});
  };

  // ── Screen share (PROFESSIONAL sessions only) ────────────────────────────────
  // Swaps the outgoing video track (camera → screen) with replaceTrack, so the
  // peer sees the screen instantly and the call is never renegotiated/dropped.
  // Stopping restores the camera track. The browser's own picker chooses entire
  // screen / window / tab.
  const isProfessional = session?.sessionType === "PROFESSIONAL";

  const stopScreenShare = async () => {
    const screen = screenStreamRef.current;
    screenStreamRef.current = null;
    if (screen) screen.getTracks().forEach((t) => { try { t.stop(); } catch {} });
    // Restore the camera track (null if the camera is off — sender just goes idle).
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    await meshRef.current?.replaceOutgoingVideo(camTrack);
    setScreenSharing(false);
    sendScreenState(false);
  };

  const toggleScreenShare = async () => {
    if (screenSharing) { await stopScreenShare(); return; }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Screen sharing isn't supported in this browser.");
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = screen.getVideoTracks()[0];
      if (!track) { screen.getTracks().forEach((t) => t.stop()); return; }
      screenStreamRef.current = screen;
      await meshRef.current?.replaceOutgoingVideo(track);
      setScreenSharing(true);
      sendScreenState(true);
      // The user can stop sharing from the browser's own "Stop sharing" bar —
      // restore the camera automatically when that happens.
      track.addEventListener("ended", () => { stopScreenShare(); }, { once: true });
    } catch (e) {
      // Permission denied or the user dismissed the picker → stay on camera quietly.
      if (e?.name !== "NotAllowedError" && e?.name !== "AbortError") {
        toast.error("Couldn't start screen sharing.");
      }
    }
  };

  // Stranger sessions have no explicit "end interview" step — mark them
  // COMPLETED the moment the call ends so they move from Upcoming to Past
  // immediately instead of lingering IN_PROGRESS until the server sweeper.
  const completeIfStranger = () => {
    const isStranger = passedOpponent.isStranger || session?.strangerOpponentId;
    if (isStranger && sessionId) {
      api.put(`/api/sessions/${sessionId}/complete`).catch(() => {});
    }
  };

  // The counterpart hung up: end the call on this side too.
  const handleRemoteLeft = () => {
    if (remoteLeftRef.current) return;
    remoteLeftRef.current = true;
    toast.info("The other participant left — the call has ended.");
    meshRef.current?.closeAll();
    setRemoteStream(null);
    setPeerConnected(false);
    completeIfStranger();
    clearNotes(); // session is over — notes only live for the session
    setTimeout(() => nav("/sessions", { replace: true }), 1200);
  };

  // Best-effort leave signal so the peer's call ends instead of showing
  // "waiting…" forever. Sent once, from the Leave button or tab close.
  const sendBye = () => {
    if (byeSentRef.current) return;
    byeSentRef.current = true;
    const to = counterpartIdRef.current;
    if (!to || !sessionId) return;
    publish(`/app/sessions/${sessionId}/signal`, { type: "bye", toUserId: to, payload: {} }).catch(() => {});
  };

  useEffect(() => {
    // pagehide fires more reliably than beforeunload (esp. mobile Safari).
    window.addEventListener("beforeunload", sendBye);
    window.addEventListener("pagehide", sendBye);
    return () => {
      window.removeEventListener("beforeunload", sendBye);
      window.removeEventListener("pagehide", sendBye);
      clearTimeout(dropTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // Send over REST — accepted by the server regardless of WebSocket health.
  // The server broadcasts to the topic (instant for the peer) and stores it in
  // history (the 4s poll delivers it even if the broadcast is missed).
  const send = async () => {
    const text = msg.trim();
    if (!text) return;
    setChat((c) => [...c, { from: "self", text, pending: true }]); // optimistic echo
    setMsg("");
    try {
      const entry = await api.post(`/api/sessions/${sessionId}/messages`, { body: text });
      setChat((c) => c.map((m) =>
        m.pending && m.text === text
          ? { seq: entry.seq, from: "self", name: entry.fromName, text: entry.body }
          : m
      ));
    } catch (e) {
      setChat((c) => c.filter((m) => !(m.pending && m.text === text)));
      toast.error(`Message failed: ${e.message || "connection issue"}`);
    }
  };

  const onCodeChange = (value) => {
    setCode(value);
    if (codeEchoRef.current) { codeEchoRef.current = false; return; } // inbound update — don't echo
    publish(`/app/sessions/${sessionId}/code`, { code: value });
  };

  const leave = async () => {
    const ok = await confirmDialog({
      title: "Leave the interview?",
      body: "You can rejoin if it's still active.",
      confirmText: "Leave",
      danger: true,
    });
    if (!ok) return;
    sendBye(); // end the call for the other participant too
    completeIfStranger();
    clearNotes(); // leaving the session entirely — clear session notes
    toast.info("You left the room.");
    nav(-1);
  };

  // ── Notes → PDF export ──────────────────────────────────────────────────────
  // jsPDF is imported on demand so it never weighs down the initial bundle.
  const downloadNotesPdf = async () => {
    const text = notes.trim();
    if (!text) { toast.info("Nothing to download yet — write some notes first."); return; }
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 48;
      const usableW = pageW - margin * 2;

      const now = new Date();
      const dateStr = now.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
      const timeStr = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text("InterviewAce — Session Notes", margin, margin);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(110);
      const metaLines = [
        `Date: ${dateStr}   Time: ${timeStr}`,
        `Session: ${sessionId || roomCode || "—"}${counterpart?.name && counterpart.name !== "Connecting…" ? `   With: ${counterpart.name}` : ""}`,
      ];
      metaLines.forEach((l, i) => doc.text(l, margin, margin + 20 + i * 14));
      doc.setDrawColor(200);
      doc.line(margin, margin + 52, pageW - margin, margin + 52);

      // Body — splitTextToSize preserves explicit line breaks and wraps long
      // lines; page-break manually when the cursor passes the bottom margin.
      doc.setTextColor(20);
      doc.setFontSize(11);
      const lineHeight = 16;
      let y = margin + 74;
      const paragraphs = text.split("\n");
      for (const para of paragraphs) {
        const wrapped = para === "" ? [""] : doc.splitTextToSize(para, usableW);
        for (const line of wrapped) {
          if (y > pageH - margin) { doc.addPage(); y = margin; }
          if (line !== "") doc.text(line, margin, y);
          y += lineHeight;
        }
      }

      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      doc.save(`interview-notes-${sessionId || "session"}-${stamp}.pdf`);
      toast.success("Notes downloaded as PDF.");
    } catch (e) {
      toast.error(`Couldn't create the PDF: ${e.message || "unknown error"}`);
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0a0a0a] text-white">
      {/* Top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <div className="flex items-center gap-4">
          <span className="wordmark text-[18px]">INTERVIEWACE</span>
          <span className="h-4 w-px bg-white/20" />
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-full bg-brand-lime text-black text-[10px] font-mono flex items-center justify-center">{counterpart.initials}</div>
            <span className="text-[12.5px]">{counterpart.name}</span>
            {counterpart.role && <span className="eyebrow text-white/40">· {counterpart.role}</span>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden lg:flex pill items-center gap-2 border border-white/15 px-3 h-8">
            <span className={cn("h-1.5 w-1.5 rounded-full", (remoteStream || peerConnected) ? "bg-brand-emerald animate-pulse" : "bg-white/30")} />
            <span className="font-mono text-[12px]">{(remoteStream || peerConnected) ? "LIVE" : "WAITING"}</span>
            <span className="font-mono text-[12px] tabular-nums">{fmtTime(elapsed)}</span>
          </div>
          <span className="eyebrow text-white/40 hidden lg:inline">Session {sessionId || "—"}</span>
        </div>
      </header>

      {connError && (
        <div className="border-b border-warning/30 bg-warning/10 px-5 py-2 text-[12.5px] text-warning">{connError}</div>
      )}

      {/* View switcher */}
      <div className="flex items-center gap-1 border-b border-white/10 bg-white/[0.02] px-5 py-2">
        {[{ id: "video", label: "Video" }, { id: "code", label: "Code" }].map((v) => (
          <button key={v.id} onClick={() => setView(v.id)} className={cn("eyebrow rounded-full px-3 py-1.5 transition-colors", view === v.id ? "bg-white text-black" : "text-white/60 hover:text-white")}>
            {v.label}
          </button>
        ))}
      </div>

      {/* `relative` anchors the chat panel when it overlays the video on mobile. */}
      <div className="relative flex flex-1 overflow-hidden">
        <main className="flex-1 relative overflow-hidden">
          {/* Video grid stays MOUNTED in every view (hidden via CSS in code
              view) — the remote <video> element is the audio sink, so
              unmounting it on view switch silenced the other participant. */}
          <div className={cn("absolute inset-0 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-3 p-3", view !== "video" && "hidden")}>
              {/* Remote */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1a1a1a] to-[#222]">
                {/* Audio sink lives OUTSIDE the camera conditional so the peer
                    stays audible with their camera off; the <video> is muted
                    so sound never plays doubled. */}
                {remoteStream && <audio ref={remoteAudioRef} autoPlay />}
                {remoteStream && (remoteCamOn || remoteSharing) ? (
                  <video ref={remoteVideoRef} autoPlay playsInline muted className={cn("h-full w-full", remoteSharing ? "object-contain bg-black" : "object-cover")} />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                    <div className="h-32 w-32 rounded-full bg-brand-lime flex items-center justify-center text-black font-mono text-[28px]">{counterpart.initials}</div>
                    <p className="text-[12.5px] text-white/40">
                      {(remoteStream || peerConnected)
                        ? `${counterpart.name}'s camera is off`
                        : `Waiting for ${counterpart.name} to join…`}
                    </p>
                  </div>
                )}
                <div className="absolute bottom-4 left-4 flex items-center gap-2 pill bg-black/60 backdrop-blur px-3 h-8 border border-white/10">
                  <span className="text-[12px]">{counterpart.name}</span>
                  {remoteSharing && <span className="eyebrow text-brand-lime">· sharing screen</span>}
                </div>
                {!remoteMicOn && (
                  <div className="absolute right-4 top-4 flex items-center gap-1.5 rounded-full bg-danger px-3 py-1.5 text-white shadow-lg" title={`${counterpart.name} is muted`}>
                    <MicOff />
                    <span className="text-[11px] font-mono uppercase tracking-wider">Muted</span>
                  </div>
                )}
                {needsTapToPlay && remoteStream && (
                  <button
                    onClick={() => {
                      // The click IS the user gesture the autoplay policy
                      // wants — retry BOTH sinks (the old handler only
                      // retried the video element, which doesn't exist while
                      // the peer's camera is off, so audio stayed dead).
                      remoteAudioRef.current?.play?.().catch(() => {});
                      remoteVideoRef.current?.play?.().catch(() => {});
                      setNeedsTapToPlay(false);
                    }}
                    className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/70 text-white"
                  >
                    <span className="pill bg-white px-5 py-2.5 font-mono text-[12px] uppercase tracking-wider text-black">▶ Click to start video &amp; audio</span>
                    <span className="text-[11px] text-white/50">Your browser blocked autoplay</span>
                  </button>
                )}
              </div>
              {/* Self */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#222] to-[#111] lg:h-[200px] lg:self-start">
                {screenSharing || (localStream && cam) ? (
                  <video ref={localVideoRef} autoPlay playsInline muted className={cn("h-full w-full", screenSharing ? "object-contain bg-black" : "object-cover")} />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="h-20 w-20 rounded-full bg-brand-citrus flex items-center justify-center text-black font-mono text-[20px]">{myInitials}</div>
                  </div>
                )}
                <div className="absolute bottom-2 left-2 pill bg-black/60 backdrop-blur px-2 h-6 border border-white/10 flex items-center gap-1">
                  <span className="text-[10px]">You{screenSharing ? " · sharing" : ""}</span>
                  {!mic && <span className="text-danger" title="Muted"><MicOff /></span>}
                </div>
              </div>
            </div>

          {view === "code" && (
            <div className="absolute inset-0 p-3">
              <CollabCodeEditor code={code} onCodeChange={onCodeChange} />
              {/* Floating remote tile so the counterpart stays visible while coding.
                  A MediaStream can feed two <video> elements; audio still comes
                  from the (hidden) main grid element. */}
              <div className="absolute bottom-6 right-6 h-[120px] w-[180px] overflow-hidden rounded-xl border border-white/15 bg-[#161616] shadow-[0_20px_40px_-16px_rgba(0,0,0,0.6)]">
                {remoteStream && (remoteCamOn || remoteSharing) ? (
                  <video ref={remotePipRef} autoPlay playsInline muted className={cn("h-full w-full", remoteSharing ? "object-contain bg-black" : "object-cover")} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-lime font-mono text-[13px] text-black">{counterpart.initials}</div>
                  </div>
                )}
                <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 backdrop-blur">
                  <span className="text-[9px]">{counterpart.name}</span>
                </div>
                {!remoteMicOn && (
                  <div className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-white" title={`${counterpart.name} is muted`}>
                    <MicOff />
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Mobile: tapping away from the overlaid panel closes it. */}
        {panelOpen && (
          <div
            className="absolute inset-0 z-20 bg-black/50 lg:hidden"
            onClick={() => setPanelOpen(false)}
            aria-hidden="true"
          />
        )}

        {panelOpen && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-[min(320px,85vw)] shrink-0 flex-col border-l border-white/10 bg-[#111] lg:static lg:z-auto lg:w-[320px] lg:bg-transparent">
            <div className="flex border-b border-white/10">
              {TABS.map((t) => (
                <button key={t} onClick={() => setTab(t)} className={cn("relative flex-1 py-3 eyebrow capitalize transition-colors", tab === t ? "bg-white/5 text-white border-b-2 border-white" : "text-white/50 hover:text-white")}>
                  <span className="relative inline-block">
                    {t}
                    {/* Panel open on Notes: the count belongs on the Chat tab,
                        which is the control that reveals those messages. */}
                    {t === "chat" && <UnreadBadge count={unreadChat} ringColor="#111" position="-right-4 -top-1" />}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-1 flex-col overflow-hidden">
              {tab === "chat" && (
                <>
                  <ul className="flex-1 space-y-3 overflow-y-auto p-4">
                    {chat.length === 0 && (
                      <li className="text-center text-[12px] text-white/30 py-8">No messages yet. Say hello 👋</li>
                    )}
                    {chat.map((c, i) => (
                      <li key={i} className={cn("flex flex-col gap-1", c.from === "self" && "items-end")}>
                        <span className="text-[10px] text-white/40">{c.from === "self" ? "You" : c.name}</span>
                        <p className={cn("max-w-[85%] rounded-xl px-3 py-2 text-[13px]", c.from === "self" ? "bg-white text-black" : "bg-white/10 text-white")}>{c.text}</p>
                      </li>
                    ))}
                    <div ref={chatEndRef} />
                  </ul>
                  <div className="border-t border-white/10 p-3">
                    <div className="flex gap-2 rounded-xl border border-white/15 bg-white/5 p-1.5">
                      <input value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Message…" maxLength={2000} className="flex-1 bg-transparent px-2 text-[13px] text-white placeholder:text-white/30 focus:outline-none" />
                      <button onClick={send} className="pill bg-white px-3 py-1.5 text-[11px] font-mono text-black">Send</button>
                    </div>
                  </div>
                </>
              )}
              {tab === "notes" && (
                <div className="flex h-full flex-col">
                  <textarea
                    value={notes}
                    onChange={(e) => updateNotes(e.target.value)}
                    placeholder="Private notes. Only you see this."
                    className="flex-1 resize-none bg-transparent p-4 text-[13px] leading-[1.6] text-white placeholder:text-white/30 focus:outline-none"
                  />
                  <div className="border-t border-white/10 p-3">
                    <button
                      onClick={downloadNotesPdf}
                      disabled={!notes.trim()}
                      className="pill w-full bg-white px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-black transition-opacity hover:opacity-90 disabled:opacity-30"
                    >
                      ↓ Download PDF
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom toolbar */}
      <footer className="flex h-20 shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-black/40 backdrop-blur-xl">
        <ToolBtn active={!mic} onClick={toggleMic} danger={!mic} label={acquiring ? "…" : mic ? "Mute" : "Unmute"}>
          {mic ? <MicOn /> : <MicOff />}
        </ToolBtn>
        <ToolBtn active={!cam} onClick={toggleCam} danger={!cam} label={acquiring ? "…" : cam ? "Stop video" : "Start video"}>
          {cam ? <CamOn /> : <CamOff />}
        </ToolBtn>
        {isProfessional && (
          <ToolBtn active={screenSharing} onClick={toggleScreenShare} label={screenSharing ? "Stop sharing" : "Share screen"}>
            <ScreenShare />
          </ToolBtn>
        )}
        <ToolBtn
          label={
            (panelOpen ? "Hide chat & notes" : "Show chat & notes")
            + (unreadChat > 0 ? ` — ${unreadChat} unread message${unreadChat === 1 ? "" : "s"}` : "")
          }
          // Reopening the panel should land on the messages being announced,
          // not on whichever tab was left showing. Only when OPENING — a click
          // that hides the panel must not also switch tabs underneath it.
          onClick={() => {
            const opening = !panelOpen;
            if (opening && unreadChat > 0) setTab("chat");
            setPanelOpen(opening);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/></svg>
          <UnreadBadge count={unreadChat} />
        </ToolBtn>
        <div className="mx-2 h-8 w-px bg-white/15" />
        <button onClick={leave} className="pill h-12 px-5 bg-danger text-white font-mono text-[12px] uppercase tracking-wider hover:bg-danger/85">
          Leave call
        </button>
      </footer>
    </div>
  );
};

// `relative` anchors the unread badge that the chat/notes button renders inside it.
const ToolBtn = ({ children, label, onClick, danger, active }) => (
  <button onClick={onClick} className={cn("pill relative flex h-12 w-12 items-center justify-center transition-colors", danger ? "bg-danger text-white hover:bg-danger/85" : "bg-white/10 text-white hover:bg-white/15", active && !danger && "ring-2 ring-white/30")} aria-label={label}>
    {children}
  </button>
);

const MicOn = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>;
const MicOff = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M1 1l22 22M9 9v3a3 3 0 005.12 2.12M15 9.34V4a3 3 0 00-5.94-.6M17 16.95A7 7 0 015 12v-2m14 0v2a7 7 0 01-.11 1.23M12 19v4M8 23h8"/></svg>;
const CamOn = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>;
const CamOff = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M16 16v1a2 2 0 01-2 2H3a2 2 0 01-2-2V7a2 2 0 012-2h2m5.66 0H14a2 2 0 012 2v3.34l1 1L23 7v10M1 1l22 22"/></svg>;
const ScreenShare = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4M12 7v6M9 10l3-3 3 3"/></svg>;
