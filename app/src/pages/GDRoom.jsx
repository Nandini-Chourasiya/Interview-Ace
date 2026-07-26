import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { subscribe, publish, connectStomp } from "@/lib/stomp";
import { useAuth } from "@/lib/auth";
import { useConfirm } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { PeerMesh, getLocalMedia, getIceServers } from "@/lib/webrtc";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";

// Module-scoped pending-leave timers keyed by roomId. React StrictMode (dev)
// double-invokes effects: join → cleanup(leave) → join. We DEFER the leave so the
// immediate re-join can cancel it — otherwise the server marks us as "left" and
// chat/mic/cam actions fail with "Not in room". On a real unmount nothing cancels
// it, so the leave still fires.
const pendingLeaves = new Map();

const CAT_COLOR = {
  General: "#d6f33d", Career: "#b8a3ff", Education: "#ffb59a",
  "Work Culture": "#178a5a", Tech: "#ff8676",
};

const initialsOf = (name) => {
  if (!name) return "??";
  const p = name.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

const pad = (n) => String(Math.floor(n)).padStart(2, "0");
const fmtTime = (s) => `${pad(s / 60)}:${pad(s % 60)}`;

// ─── Video tile ──────────────────────────────────────────────────────────────
const Tile = ({ stream, name, color, isSelf, muted, camOff, playNonce, onPlayBlocked }) => {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  // Re-attach the stream whenever it changes OR the <video> remounts (camOff toggled).
  // Without `camOff` in the deps, turning the camera back on mounts a fresh <video>
  // whose srcObject is never set, leaving it black. `playNonce` retries play()
  // after the user taps the autoplay-unblock banner (a real user gesture).
  useEffect(() => {
    if (videoRef.current && stream && !camOff) {
      videoRef.current.srcObject = stream;
      videoRef.current.play?.().catch(() => { if (!isSelf) onPlayBlocked?.(); });
    }
  }, [stream, camOff, playNonce]);

  // AUDIO IS SEPARATE from the video element, and always mounted: the <video>
  // only exists while the camera is on, so with cameras off there was no
  // audio sink at all — the whole room was silent. The <video> stays muted
  // (even for remote peers) so sound never plays doubled.
  useEffect(() => {
    if (!isSelf && audioRef.current && stream) {
      audioRef.current.srcObject = stream;
      audioRef.current.play?.().catch(() => onPlayBlocked?.());
    }
  }, [stream, isSelf, playNonce]);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-black/40">
      {!isSelf && stream && <audio ref={audioRef} autoPlay />}
      {stream && !camOff ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3" style={{ background: "linear-gradient(145deg,#1c1c1c 0%,#131313 100%)" }}>
          <div
            className="flex items-center justify-center rounded-full font-semibold"
            style={{ width: 64, height: 64, fontSize: 18, backgroundColor: color, color: "#0a0a0a" }}
          >
            {initialsOf(name)}
          </div>
          {camOff && <span className="text-white/30" style={{ fontSize: 10 }}>Camera off</span>}
        </div>
      )}

      <div
        className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-3 py-2"
        style={{ background: "linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)" }}
      >
        <span className="truncate text-[12px] font-medium text-white">
          {isSelf ? `${name} (You)` : name}
        </span>
        {muted && (
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500" title="Muted">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
              <line x1="1" y1="1" x2="23" y2="23" />
              <path d="M9 9v3a3 3 0 005.12 2.12" />
              <path d="M17 16.95A7 7 0 015 12v-2" />
              <path d="M15 9.34V4a3 3 0 00-5.94-.6" />
            </svg>
          </div>
        )}
      </div>

      {isSelf && (
        <span className="absolute top-2.5 right-2.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: `${color}30`, color }}>
          YOU
        </span>
      )}
    </div>
  );
};

const CtrlBtn = ({ onClick, off, danger, label, children }) => (
  <div className="flex flex-col items-center gap-1.5">
    <button
      onClick={onClick}
      className={cn(
        "relative flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-150 active:scale-95",
        danger ? "bg-red-500 text-white hover:bg-red-600"
        : off ? "bg-red-500 text-white hover:bg-red-600 ring-2 ring-red-400/40"
        : "bg-white/10 text-white hover:bg-white/18"
      )}
    >
      {children}
    </button>
    {label && (<span className="text-[10px] font-medium" style={{ color: "rgba(255,255,255,0.5)" }}>{label}</span>)}
  </div>
);

const Icons = {
  mic: (off) => off ? (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 005.12 2.12"/><path d="M17 16.95A7 7 0 015 12v-2"/></svg>)
    : (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/></svg>),
  cam: (off) => off ? (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M16 16v1a2 2 0 01-2 2H3a2 2 0 01-2-2V7a2 2 0 012-2h2"/><line x1="1" y1="1" x2="23" y2="23"/></svg>)
    : (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>),
  chat: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>,
  leave: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10.68 13.31a16 16 0 003.41 2.6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7 2 2 0 011.72 2v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07"/><line x1="23" y1="1" x2="1" y2="23"/></svg>,
};

// ─── GDRoom component ────────────────────────────────────────────────────────
export const GDRoom = () => {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const confirm = useConfirm();

  const [room, setRoom] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [mediaError, setMediaError] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState(new Map());
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [localStream, setLocalStream] = useState(null); // drives the self tile (state → re-renders)
  const [acquiring, setAcquiring] = useState(false);

  const localStreamRef = useRef(null);
  const meshRef = useRef(null);
  const messagesEndRef = useRef(null);
  const dialAtRef = useRef(new Map());     // peerId -> first dial timestamp (stall detection)
  const [playNonce, setPlayNonce] = useState(0);        // bump = retry blocked autoplay
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [roomEnded, setRoomEnded] = useState(false);
  const endedRef = useRef(false);

  // Time's up (or the server ended the room): tell the user, tear down all
  // connections, and take everyone back to the lobby — instead of leaving
  // them staring at an empty 0/10 room.
  const handleRoomEnded = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    setRoomEnded(true);
    meshRef.current?.closeAll();
    localStreamRef.current?.getTracks().forEach((t) => { try { t.stop(); } catch {} });
    setTimeout(() => navigate("/gd/rooms", { replace: true }), 3500);
  };

  // Dial a peer and remember when we first tried — lets the poll detect
  // connections that silently stalled (our offer was sent before the peer
  // subscribed to its signal queue, e.g. during a first-visit permission
  // prompt) and tear them down for a fresh attempt.
  const dialPeer = (peerId) => {
    if (!dialAtRef.current.has(peerId)) dialAtRef.current.set(peerId, Date.now());
    meshRef.current?.dial(peerId);
  };

  // Set the local stream in both the ref (for cleanup) and state (for rendering).
  const applyLocalStream = (stream) => {
    localStreamRef.current = stream;
    setLocalStream(stream);
    meshRef.current?.updateLocalStream?.(stream);
  };

  useEffect(() => {
    let cancelled = false;
    let unsubState, unsubMessages, unsubSignal;

    // Cancel any deferred leave from a just-prior unmount (StrictMode remount).
    if (pendingLeaves.has(roomId)) {
      clearTimeout(pendingLeaves.get(roomId));
      pendingLeaves.delete(roomId);
    }

    (async () => {
      // ── Step 1: JOIN (critical) — must set the room so the UI renders. ──
      let result;
      try {
        result = await api.post(`/api/gd/rooms/${roomId}/join`);
      } catch (e) {
        if (!cancelled) setMediaError(e.message || "Couldn't join the room. Try refreshing.");
        return;
      }
      if (cancelled) return;
      setRoom(result.room);
      setParticipants(result.room.participants || []);
      setMessages((result.room.recentMessages || []).map((m) => ({
        id: m.id, from: m.fromName, body: m.body, isSelf: m.fromUserId === user?.id, time: m.createdAt,
      })));

      // ── Step 2: media + realtime (enhancements) — failures here must NOT
      // wipe the room or block participation; chat/state still work over STOMP. ──
      try {
        // Try to get camera + mic up front, but don't block joining if denied —
        // the user can enable them later via the Camera / Mic buttons.
        // Track what we actually got so the server (whose participant row
        // defaults to mic+cam ON) can be corrected — otherwise everyone else
        // renders a black "camera on" tile for a user who has no camera.
        let gotVideo = false, gotAudio = false;
        try {
          const stream = await getLocalMedia({ video: true, audio: true });
          if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          localStreamRef.current = stream;
          setLocalStream(stream);
          setCamOn(true);
          setMicOn(true);
          gotVideo = true; gotAudio = true;
        } catch (e) {
          try {
            const audioOnlyStream = await getLocalMedia({ video: false, audio: true });
            if (!cancelled) {
              localStreamRef.current = audioOnlyStream;
              setLocalStream(audioOnlyStream);
              setMicOn(true);
              setCamOn(false);
              gotAudio = true;
            } else {
              audioOnlyStream.getTracks().forEach((t) => t.stop());
            }
          } catch (audioError) {
            // No media at all — chat-only. Buttons will request permission on click.
            if (!cancelled) {
              setMicOn(false);
              setCamOn(false);
            }
          }
        }
        // Reconcile the server's optimistic mic/cam=ON defaults with reality.
        if (!gotVideo) api.put(`/api/gd/rooms/${roomId}/cam`, { on: false }).catch(() => {});
        if (!gotAudio) api.put(`/api/gd/rooms/${roomId}/mic`, { on: false }).catch(() => {});

        // Resolve ICE servers (may fetch TURN credentials) BEFORE creating the
        // mesh — connections made without a relay can't traverse strict NATs.
        const iceServers = await getIceServers();
        await connectStomp();
        if (cancelled) return;

        meshRef.current = new PeerMesh({
          selfId: user?.id,
          localStream: localStreamRef.current,
          iceServers,
          sendSignal: async (toUserId, type, payload) =>
            publish(`/app/gd/${roomId}/signal`, { type, toUserId, payload }),
          onRemoteStream: (peerId, stream) =>
            setRemoteStreams((m) => { const n = new Map(m); n.set(peerId, stream); return n; }),
          onPeerClose: (peerId) =>
            setRemoteStreams((m) => { const n = new Map(m); n.delete(peerId); return n; }),
        });

        unsubState = await subscribe(`/topic/gd/${roomId}/state`, (state) => {
          // The end-of-room broadcast carries only {status, endedAt} — no
          // participants — so it was silently ignored and users were left
          // staring at an empty room.
          if (state?.status === "ENDED") { handleRoomEnded(); return; }
          if (!state || !state.participants) return;
          setRoom((r) => ({ ...r, ...state }));
          setParticipants(state.participants);
          const knownIds = new Set(meshRef.current?.peers?.keys() || []);
          for (const p of state.participants) {
            if (p.userId !== user?.id && !knownIds.has(p.userId)) {
              dialPeer(p.userId);
            }
          }
        });

        unsubMessages = await subscribe(`/topic/gd/${roomId}/messages`, (msg) => {
          // Our own messages are already shown via optimistic echo — replace the
          // pending placeholder with the server copy (so it gets the real id/time),
          // and append everyone else's.
          setMessages((arr) => {
            if (msg.fromUserId === user?.id) {
              const idx = arr.findIndex((m) => m.pending && m.body === msg.body);
              if (idx !== -1) {
                const next = [...arr];
                next[idx] = { id: msg.id, from: msg.fromName, body: msg.body, isSelf: true, time: msg.createdAt };
                return next;
              }
              // No matching pending echo (e.g. sent from another device) — avoid dup
              if (arr.some((m) => m.id === msg.id)) return arr;
            }
            return [...arr, {
              id: msg.id, from: msg.fromName, body: msg.body, isSelf: msg.fromUserId === user?.id, time: msg.createdAt,
            }];
          });
        });

        unsubSignal = await subscribe(`/user/queue/gd/${roomId}/signal`, (sig) => {
          meshRef.current?.handleSignal(sig);
        });

        for (const p of result.room.participants || []) {
          if (p.userId !== user?.id) dialPeer(p.userId);
        }
      } catch (e) {
        // Realtime/media failed but we ARE in the room — show a soft notice only.
        if (!cancelled) setMediaError("Live audio/video had trouble connecting. Chat still works — try the Camera/Mic buttons.");
      }
    })();

    return () => {
      cancelled = true;
      unsubState?.(); unsubMessages?.(); unsubSignal?.();
      meshRef.current?.closeAll();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      // Defer the leave — a StrictMode remount (or fast back/forward) cancels it.
      const timer = setTimeout(() => {
        api.post(`/api/gd/rooms/${roomId}/leave`).catch(() => {});
        pendingLeaves.delete(roomId);
      }, 1000);
      pendingLeaves.set(roomId, timer);
    };
  }, [roomId, user?.id]);

  // ── Poll fallback: reconcile room state every 5s ───────────────────────────
  // STOMP broadcasts are the fast path, but if a window's socket is mid-reconnect
  // when someone joins/leaves/chats, that broadcast is lost. Polling the room
  // detail guarantees every client converges on the same participants, status,
  // timer, and chat history within seconds — this is what keeps two browsers'
  // People lists consistent.
  useEffect(() => {
    if (!roomId) return;
    let stopped = false;
    const tick = async () => {
      try {
        const d = await api.get(`/api/gd/rooms/${roomId}`);
        if (stopped || !d) return;
        if (d.status === "ENDED") { handleRoomEnded(); return; }
        setRoom((r) => ({ ...r, ...d }));
        if (Array.isArray(d.participants)) {
          setParticipants(d.participants);
          for (const p of d.participants) {
            if (p.userId === user?.id) continue;
            const pc = meshRef.current?.peers?.get(p.userId);
            if (!pc) {
              // Peer the state-broadcast may have missed — dial it.
              dialAtRef.current.delete(p.userId);
              dialPeer(p.userId);
            } else if (pc.connectionState === "connected") {
              dialAtRef.current.delete(p.userId);
            } else {
              // Connection exists but never came up (offer lost while the
              // peer was still subscribing) — after 12s, restart it fresh.
              const since = dialAtRef.current.get(p.userId) || Date.now();
              if (!dialAtRef.current.has(p.userId)) dialAtRef.current.set(p.userId, since);
              if (Date.now() - since > 12_000) {
                meshRef.current?.close(p.userId);
                dialAtRef.current.set(p.userId, Date.now());
                dialPeer(p.userId);
              }
            }
          }
        }
        // Backfill chat messages missed while the socket was down (merge by id)
        if (Array.isArray(d.recentMessages) && d.recentMessages.length) {
          setMessages((arr) => {
            const known = new Set(arr.map((m) => m.id));
            const missed = d.recentMessages
              .filter((m) => !known.has(m.id))
              .map((m) => ({
                id: m.id, from: m.fromName, body: m.body,
                isSelf: m.fromUserId === user?.id, time: m.createdAt,
              }));
            return missed.length ? [...arr, ...missed] : arr;
          });
        }
      } catch { /* transient — next tick retries */ }
    };
    const id = setInterval(tick, 5000);
    return () => { stopped = true; clearInterval(id); };
  }, [roomId, user?.id]);

  useEffect(() => {
    if (chatOpen) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatOpen]);

  // ── Unread chat badge ───────────────────────────────────────────────────────
  // Same hook as LiveRoom, so GD/stranger/professional all behave identically.
  // `ready` waits for the join response, which delivers `room` and the room's
  // recentMessages backlog together — that backlog predates us, so it primes
  // the counter instead of arriving pre-badged.
  const unreadChat = useUnreadMessages({
    messages,
    isOpen: chatOpen,
    isIncoming: (m) => !m.isSelf,
    ready: !!room,
  });

  useEffect(() => {
    if (!room?.endsAt) return;
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(room.endsAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(s);
      // Don't wait for the server's 30s end-sweep — the countdown reaching
      // zero locally already means the discussion is over.
      if (s <= 0 && room?.status === "ACTIVE") handleRoomEnded();
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [room?.endsAt]);

  const catColor = CAT_COLOR[room?.category] || "#d6f33d";
  const timerColor = secondsLeft === null ? "#888" : secondsLeft < 60 ? "#ef4444" : secondsLeft < 300 ? "#f59e0b" : "#d6f33d";

  // Chat send goes over REST, not the WebSocket. Rationale: a STOMP publish
  // depends on the SENDER's socket being healthy at that exact moment — if it
  // isn't, the message is silently lost (never persisted, nothing to deliver).
  // REST always persists; the server broadcasts to everyone's topic, and the
  // 5s detail poll backfills any receiver whose socket missed it.
  const sendChat = async () => {
    const text = input.trim();
    if (!text) return;
    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    // Optimistic echo — appears instantly for the sender.
    setMessages((arr) => [...arr, {
      id: localId, from: user?.name || "You", body: text, isSelf: true,
      time: new Date().toISOString(), pending: true,
    }]);
    setInput("");
    try {
      const dto = await api.post(`/api/gd/rooms/${roomId}/messages`, { body: text });
      // Reconcile: swap the optimistic entry for the server copy (unless the
      // topic broadcast already did it — then just drop the duplicate).
      setMessages((arr) => {
        const serverSeen = arr.some((m) => m.id === dto.id);
        return arr
          .filter((m) => !(m.id === localId && serverSeen))
          .map((m) => m.id === localId
            ? { id: dto.id, from: dto.fromName, body: dto.body, isSelf: true, time: dto.createdAt }
            : m);
      });
    } catch (e) {
      // Surface the failure and remove the phantom bubble.
      setMessages((arr) => arr.filter((m) => m.id !== localId));
      toast.error(`Message failed: ${e.message || "check your connection"}`);
    }
  };

  // Acquire (or extend) the local stream to include the requested kind of track.
  // Merges new tracks into the existing stream so we never drop the other one.
  const acquireMedia = async ({ video = false, audio = false }) => {
    setAcquiring(true);
    setMediaError(null);
    try {
      const fresh = await getLocalMedia({ video, audio });
      const existing = localStreamRef.current;
      let merged = fresh;
      if (existing) {
        merged = new MediaStream();
        // Keep existing tracks we're NOT replacing
        existing.getTracks().forEach((t) => {
          const replacing = (t.kind === "video" && video) || (t.kind === "audio" && audio);
          if (!replacing) merged.addTrack(t);
          else { try { t.stop(); } catch {} }
        });
        fresh.getTracks().forEach((t) => merged.addTrack(t));
      }
      applyLocalStream(merged);
      return merged;
    } catch (e) {
      setMediaError(
        video
          ? "Couldn't access your camera. Check browser permissions (the camera icon in the address bar) and that no other app is using it."
          : "Couldn't access your microphone. Check browser permissions and that no other app is using it."
      );
      return null;
    } finally {
      setAcquiring(false);
    }
  };

  const toggleMic = async () => {
    const stream = localStreamRef.current;
    const audioTracks = stream?.getAudioTracks() || [];
    if (audioTracks.length === 0) {
      // No mic yet — request permission now
      const merged = await acquireMedia({ audio: true });
      if (merged) {
        setMicOn(true);
        try { await api.put(`/api/gd/rooms/${roomId}/mic`, { on: true }); } catch {}
      }
      return;
    }
    const next = !micOn;
    setMicOn(next);
    audioTracks.forEach((t) => { t.enabled = next; });
    // Also hard-set the tracks the peer connections are actually SENDING —
    // muting only the local stream can miss the sender's track after a
    // stream re-acquire, leaving a "muted" user audible to everyone.
    meshRef.current?.setTrackEnabled?.("audio", next);
    try { await api.put(`/api/gd/rooms/${roomId}/mic`, { on: next }); } catch {}
  };

  const toggleCam = async () => {
    const stream = localStreamRef.current;
    const videoTracks = stream?.getVideoTracks() || [];
    if (videoTracks.length === 0) {
      // No camera yet — request permission now
      const merged = await acquireMedia({ video: true });
      if (merged) {
        setCamOn(true);
        try { await api.put(`/api/gd/rooms/${roomId}/cam`, { on: true }); } catch {}
      }
      return;
    }
    const next = !camOn;
    setCamOn(next);
    videoTracks.forEach((t) => { t.enabled = next; });
    meshRef.current?.setTrackEnabled?.("video", next);
    try { await api.put(`/api/gd/rooms/${roomId}/cam`, { on: next }); } catch {}
  };

  const leave = async () => {
    const confirmed = await confirm({
      title: "Leave this session?",
      body: "Are you sure you want to quit? You won't be able to rejoin.",
      confirmText: "Yes, leave",
      cancelText: "Stay",
      danger: true,
    });
    if (confirmed) navigate("/dashboard/developer");
  };

  const tiles = useMemo(() => {
    if (!user) return [];
    return participants.map((p) => {
      const isSelf = p.userId === user.id;
      return {
        ...p,
        stream: isSelf ? localStream : remoteStreams.get(p.userId),
        // For the self tile, reflect the live local mic/cam toggle state.
        micOn: isSelf ? micOn : p.micOn,
        camOn: isSelf ? camOn : p.camOn,
        isSelf,
      };
    });
  }, [participants, remoteStreams, user, localStream, micOn, camOn]);

  // The grid's column count is applied as an inline style, so no CSS breakpoint
  // can override it — the viewport has to be tracked in JS. Reactive rather than
  // read once, so rotating the device re-lays out the tiles.
  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = (e) => setIsNarrow(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Tile count alone is the wrong basis on a portrait phone: two tiles side by
  // side get ~176px of width but the full column height, so each becomes a tall
  // strip and object-cover crops hard into the middle of the frame. Stacking
  // them instead gives each tile the full width and a roughly landscape shape.
  const cols = isNarrow
    ? (tiles.length <= 2 ? 1 : 2)
    : (tiles.length <= 1 ? 1 : tiles.length <= 4 ? 2 : tiles.length <= 9 ? 3 : 4);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden" style={{ background: "#0d0d0d", color: "#fff" }}>
      {/* ── Time's-up overlay ── */}
      {roomEnded && (
        <div className="fixed inset-0 z-[9995] flex flex-col items-center justify-center gap-4 bg-black/85 backdrop-blur">
          <div className="flex h-20 w-20 items-center justify-center rounded-full text-[34px]" style={{ backgroundColor: catColor, color: "#0a0a0a" }}>
            ⏱
          </div>
          <p className="text-[26px] font-semibold text-white">Time&rsquo;s up!</p>
          <p className="max-w-[360px] text-center text-[13.5px] text-white/50">
            This discussion has ended. Great job participating — you&rsquo;re being taken back to the rooms lobby.
          </p>
          <p className="text-[11px] font-mono uppercase tracking-wider text-white/30">Redirecting…</p>
        </div>
      )}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-5">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: `${catColor}22`, color: catColor }}>
              {room?.category || "—"}
            </span>
            <span className="text-[10px] text-white/30">· Room {roomId}</span>
          </div>
          <p className="truncate text-[13px] font-medium text-white/80 mt-0.5">{room?.topic || "Loading…"}</p>
        </div>
        <div className="flex items-center gap-5 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[12px] text-white/60">{participants.length}/{room?.maxMembers || 10}</span>
          </div>
          <div className="h-5 w-px bg-white/10" />
          <div className="text-right">
            {room?.status === "WAITING" ? (
              <>
                <p className="font-mono text-[14px] font-bold leading-none" style={{ color: "#f59e0b" }}>
                  WAITING
                </p>
                <p className="text-white/30" style={{ fontSize: 9 }}>need 1 more to start</p>
              </>
            ) : (
              <>
                <p className="font-mono text-[20px] font-bold leading-none tabular-nums" style={{ color: timerColor }}>
                  {secondsLeft !== null ? fmtTime(secondsLeft) : "--:--"}
                </p>
                <p className="text-white/30" style={{ fontSize: 9 }}>remaining</p>
              </>
            )}
          </div>
        </div>
      </header>

      {mediaError && (
        <div className="bg-red-500/15 border-b border-red-500/30 px-5 py-3 text-[12.5px] text-red-300 space-y-1">
          <div className="font-medium">⚠️ Camera/Microphone Issue</div>
          <div>{mediaError}</div>
          <div className="text-red-400/70 mt-2">💡 Chat still works. You can participate via text.</div>
        </div>
      )}

      {autoplayBlocked && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/15 px-5 py-2.5 text-[12.5px] text-amber-300">
          <span>Your browser blocked video/audio autoplay for this first visit.</span>
          <button
            onClick={() => { setAutoplayBlocked(false); setPlayNonce((n) => n + 1); }}
            className="shrink-0 rounded-full bg-amber-400 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-black"
          >
            ▶ Enable video &amp; audio
          </button>
        </div>
      )}

      {/* `relative` anchors the chat/people panels when they overlay on mobile. */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Tighter padding on phones: 16px each side costs ~9% of a 375px
            viewport, which is width the video tiles need more than the chrome. */}
        <div className="flex flex-1 flex-col overflow-hidden p-2 pb-0 sm:p-4 sm:pb-0">
          {/* minmax(0,1fr) rows + fill-cell tiles: fixed-aspect tiles inside 1fr
              rows overflowed and overlapped once the grid had 2+ rows. */}
          <div className="grid flex-1 gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)", minHeight: 0 }}>
            {tiles.map((t) => (
              <Tile
                key={t.userId}
                stream={t.stream}
                name={t.name}
                color={t.color}
                isSelf={t.isSelf}
                muted={!t.micOn}
                camOff={!t.camOn}
                playNonce={playNonce}
                onPlayBlocked={() => setAutoplayBlocked(true)}
              />
            ))}
          </div>
        </div>

        {/* Mobile: the panels overlay the video, so tapping away closes them. */}
        {(chatOpen || peopleOpen) && (
          <div
            className="absolute inset-0 z-20 bg-black/50 sm:hidden"
            onClick={() => { setChatOpen(false); setPeopleOpen(false); }}
            aria-hidden="true"
          />
        )}

        {chatOpen && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-[min(320px,88vw)] shrink-0 flex-col border-l border-white/10 sm:static sm:z-auto sm:w-80" style={{ background: "#111" }}>
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="text-[13px] font-medium text-white">Chat</p>
              <button onClick={() => setChatOpen(false)} className="text-white/40 text-[20px] leading-none hover:text-white/80">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3">
              {messages.map((m) => (
                <div key={m.id} className={cn("flex flex-col gap-1", m.isSelf ? "items-end" : "items-start")}>
                  <span className="text-[10px] text-white/30">{m.from}</span>
                  <div
                    className={cn(
                      "rounded-xl px-3 py-2 text-[12.5px] leading-[1.55] max-w-[85%]",
                      m.isSelf ? "rounded-tr-sm text-[#0a0a0a]" : "rounded-tl-sm text-white/80 bg-white/8"
                    )}
                    style={m.isSelf ? { backgroundColor: catColor } : {}}
                  >
                    {m.body}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
            <div className="border-t border-white/10 p-3">
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 focus-within:border-white/25">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } }}
                  placeholder="Message everyone…"
                  maxLength={2000}
                  className="flex-1 bg-transparent text-[12.5px] text-white placeholder:text-white/30 focus:outline-none"
                />
                <button
                  onClick={sendChat}
                  disabled={!input.trim()}
                  className="flex h-6 w-6 items-center justify-center rounded-lg disabled:opacity-25"
                  style={{ backgroundColor: catColor, color: "#0a0a0a" }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                  </svg>
                </button>
              </div>
            </div>
          </aside>
        )}

        {/* ── People panel (like Google Meet's "People" tab) ──────────────── */}
        {peopleOpen && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-[min(320px,88vw)] shrink-0 flex-col border-l border-white/10 sm:static sm:z-auto sm:w-80" style={{ background: "#111" }}>
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="text-[13px] font-medium text-white">
                People <span className="text-white/40">· {participants.length}</span>
              </p>
              <button onClick={() => setPeopleOpen(false)} className="text-white/40 text-[20px] leading-none hover:text-white/80">×</button>
            </div>
            <ul className="flex-1 overflow-y-auto px-2 py-2">
              {tiles.map((t) => (
                <li key={t.userId} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-white/5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                    style={{ backgroundColor: t.color, color: "#0a0a0a" }}>
                    {initialsOf(t.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-white">
                      {t.name} {t.isSelf && <span className="text-white/40">(You)</span>}
                    </p>
                    <p className="text-[10.5px] text-white/35">
                      {room?.hostId === t.userId ? "Host" : "Participant"}
                    </p>
                  </div>
                  {/* Mic status */}
                  <span className={cn("flex h-6 w-6 items-center justify-center", t.micOn ? "text-white/70" : "text-red-400")}>
                    {t.micOn ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/></svg>
                    ) : (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M1 1l22 22M9 9v3a3 3 0 005.12 2.12M15 9.34V4a3 3 0 00-5.94-.6M17 16.95A7 7 0 015 12v-2"/></svg>
                    )}
                  </span>
                  {/* Cam status */}
                  <span className={cn("flex h-6 w-6 items-center justify-center", t.camOn ? "text-white/70" : "text-red-400")}>
                    {t.camOn ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                    ) : (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M16 16v1a2 2 0 01-2 2H3a2 2 0 01-2-2V7a2 2 0 012-2h2m13 8.34V7a2 2 0 00-2-2h-7M1 1l22 22"/></svg>
                    )}
                  </span>
                </li>
              ))}
              {participants.length < (room?.maxMembers || 10) && (
                <li className="mt-2 rounded-xl border border-dashed border-white/10 px-3 py-3 text-center text-[11.5px] text-white/30">
                  Waiting for more people to join…<br />Share <span className="text-white/50">Room {roomId}</span>
                </li>
              )}
            </ul>
          </aside>
        )}
      </div>

      {/* gap-2 on phones: five 48px controls plus the divider overflow a 320px
          viewport at gap-4, pushing Leave off-screen. */}
      <div className="flex h-20 shrink-0 items-center justify-center gap-2 border-t border-white/10 sm:gap-4" style={{ background: "rgba(10,10,10,0.96)" }}>
        <CtrlBtn onClick={toggleMic} off={!micOn} label={acquiring ? "…" : micOn ? "Mic on" : "Mic off"}>
          {Icons.mic(!micOn)}
        </CtrlBtn>
        <CtrlBtn onClick={toggleCam} off={!camOn} label={acquiring ? "…" : camOn ? "Camera on" : "Camera off"}>
          {Icons.cam(!camOn)}
        </CtrlBtn>
        <CtrlBtn onClick={() => { setChatOpen((v) => !v); setPeopleOpen(false); }} off={false} label={chatOpen ? "Hide chat" : "Chat"}>
          {Icons.chat}
          <UnreadBadge count={unreadChat} />
        </CtrlBtn>
        <CtrlBtn onClick={() => { setPeopleOpen((v) => !v); setChatOpen(false); }} off={false} label={peopleOpen ? "Hide people" : `People · ${participants.length}`}>
          <span className="relative">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
            </svg>
            {participants.length > 0 && (
              <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-[#0a0a0a]" style={{ backgroundColor: catColor }}>
                {participants.length}
              </span>
            )}
          </span>
        </CtrlBtn>
        <div className="mx-2 h-8 w-px bg-white/10" />
        <CtrlBtn danger label="Leave" onClick={leave}>
          {Icons.leave}
        </CtrlBtn>
      </div>
    </div>
  );
};
