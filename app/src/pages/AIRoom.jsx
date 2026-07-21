import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
import { useConfirm } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";

// ─── Notepad-style code editor ────────────────────────────────────────────────
// A plain writing surface for code during the interview — line numbers, tab
// indentation, auto-resize. Deliberately NOT a compiler or terminal: code is
// written here and pasted into the chat for the AI to evaluate.
const CodeNotepad = ({ value, onChange }) => {
  const taRef = useRef(null);

  // Auto-resize: the textarea grows with its content so the outer container
  // owns scrolling and the line-number gutter stays perfectly in sync.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [value]);

  const handleKeyDown = (e) => {
    const ta = e.target;
    const { selectionStart: start, selectionEnd: end } = ta;

    // Tab / Shift+Tab → indent / outdent (2 spaces)
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        const lineStart = value.lastIndexOf("\n", start - 1) + 1;
        const line = value.slice(lineStart);
        const removed = line.startsWith("  ") ? 2 : line.startsWith(" ") ? 1 : 0;
        if (removed > 0) {
          onChange(value.slice(0, lineStart) + value.slice(lineStart + removed));
          requestAnimationFrame(() => ta.setSelectionRange(Math.max(lineStart, start - removed), Math.max(lineStart, end - removed)));
        }
      } else {
        onChange(value.slice(0, start) + "  " + value.slice(end));
        requestAnimationFrame(() => ta.setSelectionRange(start + 2, start + 2));
      }
      return;
    }

    // Enter → keep the current line's indentation
    if (e.key === "Enter") {
      e.preventDefault();
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const indent = (value.slice(lineStart, start).match(/^[ \t]*/) || [""])[0];
      const insert = "\n" + indent;
      onChange(value.slice(0, start) + insert + value.slice(end));
      requestAnimationFrame(() => ta.setSelectionRange(start + insert.length, start + insert.length));
    }
  };

  const lines = value.split("\n").length;

  return (
    <div className="flex-1 overflow-auto rounded-xl border border-line bg-white">
      <div className="flex min-h-full">
        {/* Line numbers */}
        <div
          aria-hidden="true"
          className="shrink-0 select-none border-r border-[#eceae4] bg-[#fafaf7] px-2.5 py-3 text-right font-mono text-[13px] leading-[1.6] text-[#b3b1aa]"
        >
          {Array.from({ length: Math.max(lines, 1) }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        {/* Writing surface */}
        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          placeholder="Write your code here…"
          className="min-h-full flex-1 resize-none overflow-hidden whitespace-pre bg-white px-3 py-3 font-mono text-[13px] leading-[1.6] text-[#1a1a1a] placeholder:text-[#b3b1aa] focus:outline-none"
        />
      </div>
    </div>
  );
};

// ─── Emotion helpers ──────────────────────────────────────────────────────────
const EMOTION_LABELS = {
  happy:     { icon: "😊", label: "Confident",  color: "text-success" },
  neutral:   { icon: "😐", label: "Neutral",    color: "text-ink-2" },
  surprised: { icon: "😮", label: "Engaged",    color: "text-primary" },
  sad:       { icon: "😕", label: "Uncertain",  color: "text-warning" },
  fearful:   { icon: "😰", label: "Nervous",    color: "text-warning" },
  disgusted: { icon: "😑", label: "Unsure",     color: "text-ink-3" },
  angry:     { icon: "😤", label: "Intense",    color: "text-danger" },
};

// ─── face-api.js loader (CDN, lazy) ──────────────────────────────────────────
const FACEAPI_CDN = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URL   = "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights";

let faceApiPromise = null;
function ensureFaceApi() {
  if (faceApiPromise) return faceApiPromise;
  faceApiPromise = new Promise((resolve, reject) => {
    if (window.faceapi) { resolve(window.faceapi); return; }
    const script = document.createElement("script");
    script.src = FACEAPI_CDN;
    script.onload = async () => {
      try {
        await Promise.all([
          window.faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          window.faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        resolve(window.faceapi);
      } catch (e) { reject(e); }
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return faceApiPromise;
}

// ─── Main component ───────────────────────────────────────────────────────────
export const AIRoom = () => {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const location = useLocation();
  const confirmDialog = useConfirm();
  const { user: authUser } = useAuth();
  const userInitials = authUser?.name
    ? authUser.name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join("").toUpperCase()
    : "ME";
  const config = location.state?.config || { mode: "text", camera: false };
  const mode = config.mode || "text";
  const cameraOn = !!config.camera;

  const firstQ  = location.state?.firstQuestion;
  const totalQ  = location.state?.totalQuestions || 7;
  const [messages, setMessages]     = useState(firstQ ? [{ role: "ai", text: firstQ }] : []);
  const [input, setInput]           = useState("");
  const [streaming, setStreaming]   = useState(false);
  const [questionNum, setQuestionNum] = useState(1);

  // Recover transcript if we landed without state
  useEffect(() => {
    if (firstQ || !sessionId) return;
    let cancelled = false;
    api.get(`/api/ai/sessions/${sessionId}`).then((d) => {
      if (cancelled) return;
      const transcript = (d.transcript || []).map((m) => ({
        role: m.sender === "AI" ? "ai" : "user",
        text: m.body,
      }));
      setMessages(transcript);
      setQuestionNum(d.transcript?.filter((m) => m.sender === "AI").length || 1);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [sessionId, firstQ]);

  const [elapsed, setElapsed]         = useState(0);
  const [panel, setPanel]             = useState("notes");
  const [notes, setNotes]             = useState("");
  const [code, setCode]               = useState("");
  const [tabSwitches, setTabSwitches] = useState(0);
  const [showCheatBanner, setShowCheatBanner] = useState(false);
  const [activeMode, setActiveMode]   = useState(mode === "both" ? "text" : mode);
  const [recording, setRecording]     = useState(false);
  const [voiceLevel, setVoiceLevel]   = useState(0);
  const [interimDisplay, setInterimDisplay] = useState(""); // live transcript while mic is open

  // Camera state
  const [camStatus, setCamStatus] = useState(cameraOn ? "requesting" : "off");
  const [camError, setCamError]   = useState(null);
  const videoRef   = useRef(null);
  const streamRef  = useRef(null);
  const feedRef    = useRef(null);

  // Face analysis state
  const [faceApiReady, setFaceApiReady] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);
  const [faceEmotion, setFaceEmotion]   = useState(null); // { expression, score }
  const faceIntervalRef = useRef(null);

  // Voice recording refs (avoid stale closures)
  const recognitionRef     = useRef(null);
  const isRecordingRef     = useRef(false);
  const finalTranscriptRef = useRef("");
  const audioCtxRef        = useRef(null);
  const animFrameRef       = useRef(null);

  // ── Timer ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // ── Tab-switch cheat detector ─────────────────────────────────────────────
  useEffect(() => {
    const onBlur = () => {
      setTabSwitches((n) => n + 1);
      setShowCheatBanner(true);
      setTimeout(() => setShowCheatBanner(false), 4000);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);

  // ── Scroll feed to bottom ─────────────────────────────────────────────────
  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming, recording]);

  // ── Camera lifecycle ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!cameraOn) return;
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCamStatus("on");
      } catch (err) {
        setCamStatus("error");
        setCamError(err.name === "NotAllowedError"
          ? "Permission denied. Allow camera access in your browser."
          : err.message || "Camera unavailable.");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [cameraOn]);

  // ── Load face-api.js once camera is live ─────────────────────────────────
  useEffect(() => {
    if (camStatus !== "on") return;
    ensureFaceApi()
      .then(() => setFaceApiReady(true))
      .catch((e) => console.warn("face-api.js failed to load:", e));
  }, [camStatus]);

  // ── Run face detection every 2 s when models are ready ───────────────────
  useEffect(() => {
    if (!faceApiReady || !videoRef.current) return;
    const run = async () => {
      if (!videoRef.current || !window.faceapi) return;
      try {
        const det = await window.faceapi
          .detectSingleFace(videoRef.current, new window.faceapi.TinyFaceDetectorOptions({ scoreThreshold: 0.4 }))
          .withFaceExpressions();
        if (det) {
          setFaceDetected(true);
          const sorted = Object.entries(det.expressions).sort((a, b) => b[1] - a[1]);
          setFaceEmotion({ expression: sorted[0][0], score: sorted[0][1] });
        } else {
          setFaceDetected(false);
          setFaceEmotion(null);
        }
      } catch (e) {
        // silent; detection failures happen during rapid navigation
      }
    };
    run();
    faceIntervalRef.current = setInterval(run, 2000);
    return () => clearInterval(faceIntervalRef.current);
  }, [faceApiReady]);

  // ── Core: send answer to backend, stream reply ────────────────────────────
  const respond = useCallback(async (userText) => {
    setMessages((m) => [...m, { role: "user", text: userText }]);
    setStreaming(true);
    try {
      const res = await api.post(`/api/ai/sessions/${sessionId}/answers`, { answer: userText });
      if (res.finished) {
        setMessages((m) => [...m, { role: "ai", text: "That's a wrap! Click 'End session' to generate your report." }]);
      } else {
        const reply = res.nextQuestion || "";
        const words = reply.split(" ");
        let acc = "";
        setMessages((m) => [...m, { role: "ai", text: "" }]);
        for (let i = 0; i < words.length; i++) {
          acc += (i === 0 ? "" : " ") + words[i];
          await new Promise((r) => setTimeout(r, 25 + Math.random() * 25));
          setMessages((m) => {
            const next = [...m];
            next[next.length - 1] = { role: "ai", text: acc };
            return next;
          });
        }
        setQuestionNum(res.questionNumber);
      }
    } catch (e) {
      setMessages((m) => [...m, { role: "ai", text: `[Error reaching server: ${e.message || "unknown"}]` }]);
    } finally {
      setStreaming(false);
    }
  }, [sessionId]);

  // ── Text send ─────────────────────────────────────────────────────────────
  const sendText = async () => {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    await respond(text);
  };

  // ── Voice: stop + submit ──────────────────────────────────────────────────
  const stopAndSubmit = useCallback(async () => {
    isRecordingRef.current = false;

    // Stop speech recognition
    recognitionRef.current?.stop();
    recognitionRef.current = null;

    // Stop audio level monitoring
    cancelAnimationFrame(animFrameRef.current);
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setVoiceLevel(0);
    setRecording(false);

    // Small wait so any in-flight onresult fires before we read the ref
    await new Promise((r) => setTimeout(r, 250));

    const text = finalTranscriptRef.current.trim();
    finalTranscriptRef.current = "";
    setInterimDisplay("");

    if (text) {
      await respond(text);
    } else {
      toast.error("Nothing was transcribed — try again.");
    }
  }, [respond]);

  // ── Voice: start ──────────────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error("Speech recognition requires Chrome or Edge.");
      return;
    }

    finalTranscriptRef.current = "";
    setInterimDisplay("");
    isRecordingRef.current = true;
    setRecording(true);

    // ── Real microphone audio level via Web Audio API ─────────────────────
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source   = ctx.createMediaStreamSource(micStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!isRecordingRef.current) return;
        analyser.getByteFrequencyData(data);
        const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
        setVoiceLevel(Math.min(rms / 80, 1)); // normalise 0-1
        animFrameRef.current = requestAnimationFrame(tick);
      };
      animFrameRef.current = requestAnimationFrame(tick);
    } catch {
      // Microphone stream for audio levels failed (e.g. already in use) — no problem
    }

    // ── Web Speech API ────────────────────────────────────────────────────
    const rec = new SpeechRec();
    recognitionRef.current = rec;
    rec.continuous      = true;
    rec.interimResults  = true;
    rec.lang            = "en-US";
    rec.maxAlternatives = 1;

    rec.onresult = (e) => {
      let interim = "";
      let finalChunk = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalChunk += t + " ";
        else interim += t;
      }
      finalTranscriptRef.current += finalChunk;
      setInterimDisplay(finalTranscriptRef.current + interim);
    };

    rec.onerror = (e) => {
      if (e.error === "aborted" || e.error === "no-speech") return;
      console.error("SpeechRecognition error:", e.error);
      if (isRecordingRef.current) toast.error(`Mic error: ${e.error}`);
    };

    // Chrome stops continuous recognition after ~60 s silence — restart it
    rec.onend = () => {
      if (isRecordingRef.current && recognitionRef.current === rec) {
        try { rec.start(); } catch {}
      }
    };

    rec.start();
  }, []);

  const toggleRecord = useCallback(async () => {
    if (recording) await stopAndSubmit();
    else await startRecording();
  }, [recording, startRecording, stopAndSubmit]);

  // ── End session ───────────────────────────────────────────────────────────
  const endingRef = useRef(false); // guard: manual End + duration auto-end can't both fire
  const [ending, setEnding] = useState(false); // mirrors the ref for the UI (disable + label)
  const finishSession = useCallback(async () => {
    if (endingRef.current) return;
    endingRef.current = true;
    setEnding(true);
    // Stop any active recording before leaving
    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      recognitionRef.current?.stop();
      cancelAnimationFrame(animFrameRef.current);
      audioCtxRef.current?.close().catch(() => {});
    }
    try {
      await api.post(`/api/ai/sessions/${sessionId}/end`);
    } catch (e) {
      console.warn("End call failed (report may still exist)", e);
    }
    nav(`/interview/ai/report/${sessionId}`);
  }, [sessionId, nav]);

  const end = async () => {
    if (endingRef.current) return;
    const ok = await confirmDialog({
      title: "End the interview?",
      body: "You'll get a full report in about 30 seconds.",
      confirmText: "End session",
      danger: true,
    });
    if (!ok || endingRef.current) return;
    toast.success("Wrapping up — generating your report.");
    await finishSession();
  };

  // ── Duration enforcement ─────────────────────────────────────────────────
  // The setup screen picks 15/30/45/60 min but nothing ended the session when
  // time ran out — the timer just counted forever. Warn near the end, then
  // auto-finish so the user always gets their report.
  const durationSec = (parseInt(config.duration) || 45) * 60;
  useEffect(() => {
    if (elapsed === durationSec - 120) {
      toast.info("2 minutes left — the interview will wrap up automatically.");
    }
    // endingRef gate: elapsed keeps ticking while the (slow) end call runs, so
    // without it this toast re-fires every second until navigation happens.
    if (elapsed >= durationSec && !endingRef.current) {
      toast.info("Time's up! Generating your report…");
      finishSession();
    }
  }, [elapsed, durationSec, finishSession]);

  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const emotionInfo = faceEmotion ? (EMOTION_LABELS[faceEmotion.expression] || EMOTION_LABELS.neutral) : null;

  return (
    <div className="flex h-[100dvh] flex-col bg-bg">
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-bg/90 px-5 backdrop-blur-xl">
        <div className="flex items-center gap-6">
          <Logo size="md" />
          <div className="hidden items-center gap-3 lg:flex">
            <MetaTag>{config.domain ? config.domain.charAt(0).toUpperCase() + config.domain.slice(1) : "AI Interview"}</MetaTag>
            <MetaTag>{config.level || "Mid"} · {config.difficulty || "Medium"}</MetaTag>
            <MetaTag>Q {questionNum} · {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</MetaTag>
            <MetaTag className="text-success">
              {mode === "both" ? "Voice + Text" : mode.charAt(0).toUpperCase() + mode.slice(1)} mode
            </MetaTag>
            {cameraOn && (
              <MetaTag className={camStatus === "on" ? "text-success" : camStatus === "error" ? "text-danger" : "text-warning"}>
                Cam {camStatus}
              </MetaTag>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="pill flex h-8 items-center gap-2 border border-line px-3">
            <span className="h-1.5 w-1.5 rounded-full bg-danger anim-pulse-dot" />
            <span className="font-mono text-[12px] tabular-nums text-ink">{fmtTime(elapsed)}</span>
          </div>
          <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" onClick={end} disabled={ending}>
            {ending ? "Ending…" : "End"}
          </Button>
        </div>
      </header>

      {/* ── Tab-switch warning ───────────────────────────────────────────── */}
      {showCheatBanner && (
        <div className="anim-fade-in border-b border-warning/30 bg-warning/15 px-5 py-2 text-[12.5px] text-warning">
          <strong>Heads up:</strong> Tab switch detected ({tabSwitches} this session). Flagged in your report.
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_400px]">
        {/* ── Conversation feed ────────────────────────────────────────── */}
        <main className="relative flex flex-col overflow-hidden">
          {/* Camera PiP */}
          {cameraOn && (
            <div className="absolute right-5 top-5 z-10 w-[200px] overflow-hidden rounded-2xl border border-line bg-black shadow-[0_10px_30px_-10px_rgba(0,0,0,0.4)]">
              <div className="relative aspect-[4/3] bg-black">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={cn("h-full w-full object-cover", camStatus !== "on" && "opacity-0")}
                />
                {camStatus === "requesting" && (
                  <div className="absolute inset-0 flex items-center justify-center text-center text-[11px] text-white/70 p-3">
                    Requesting camera…<br />allow in your browser
                  </div>
                )}
                {camStatus === "error" && (
                  <div className="absolute inset-0 flex items-center justify-center text-center text-[11px] text-danger p-3">
                    {camError}
                  </div>
                )}

                {/* Bottom bar: rec dot + emotion */}
                <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-2 py-1.5 bg-black/60 backdrop-blur-sm">
                  <div className="flex items-center gap-1.5">
                    <span className={cn("h-1.5 w-1.5 rounded-full", camStatus === "on" ? "bg-danger anim-pulse-dot" : "bg-white/40")} />
                    <span className="font-mono text-[9px] text-white">YOU</span>
                  </div>
                  {/* Emotion badge */}
                  {faceApiReady && camStatus === "on" && (
                    <span className={cn("text-[9px] font-semibold", faceDetected && emotionInfo ? emotionInfo.color : "text-white/40")}>
                      {faceDetected && emotionInfo
                        ? `${emotionInfo.icon} ${emotionInfo.label}`
                        : "👤 No face"}
                    </span>
                  )}
                  {/* Loading indicator while models load */}
                  {!faceApiReady && camStatus === "on" && (
                    <span className="text-[9px] text-white/40 italic">loading AI…</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Messages */}
          <div ref={feedRef} className="flex-1 overflow-y-auto px-5 py-6 lg:px-10 lg:py-8">
            <div className="mx-auto flex max-w-[720px] flex-col gap-5">
              {messages.map((m, i) => (
                <Message key={i} role={m.role} text={m.text} userInitials={userInitials} />
              ))}
              {streaming && <TypingIndicator />}

              {/* Live voice recording bubble */}
              {recording && (
                <div className="flex justify-end gap-3">
                  <div className="flex-1 max-w-[85%]">
                    <p className="eyebrow text-danger mb-1.5 text-right" style={{ animation: "pulse 1s infinite" }}>
                      🎙 Listening…
                    </p>
                    <div className="rounded-2xl rounded-tr-sm border border-danger/30 bg-danger/10 overflow-hidden">
                      {/* Waveform */}
                      <div className="px-4 py-2 flex items-end gap-0.5 justify-end h-10">
                        {Array.from({ length: 32 }).map((_, i) => {
                          const phase = i / 32;
                          const wave = Math.sin(Date.now() / 120 + phase * Math.PI * 4);
                          const h = 3 + wave * voiceLevel * 14 + voiceLevel * 6;
                          return (
                            <span
                              key={i}
                              className="rounded-full bg-danger"
                              style={{ width: "2px", height: `${Math.max(3, h)}px`, transition: "height 80ms ease" }}
                            />
                          );
                        })}
                      </div>
                      {/* Live transcript preview */}
                      {interimDisplay && (
                        <div className="px-4 pb-3 text-[12.5px] leading-[1.5] text-ink-2 border-t border-danger/20 pt-2">
                          {interimDisplay}
                          <span className="inline-block w-0.5 h-3 bg-danger ml-0.5 align-middle" style={{ animation: "blink 1s step-end infinite" }} />
                        </div>
                      )}
                      {!interimDisplay && (
                        <div className="px-4 pb-3 text-[11.5px] text-ink-4 italic">
                          Start speaking — transcript appears here
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Composer ─────────────────────────────────────────────────── */}
          <div className="shrink-0 border-t border-line bg-bg px-5 py-4 lg:px-10">
            <div className="mx-auto max-w-[720px]">
              {/* Mode switcher for "both" */}
              {mode === "both" && (
                <div className="mb-3 flex items-center gap-1 rounded-full border border-line bg-bg-elevated p-0.5 w-fit">
                  {["text", "voice"].map((m) => (
                    <button
                      key={m}
                      onClick={() => setActiveMode(m)}
                      className={cn(
                        "eyebrow rounded-full px-3 py-1.5 transition-colors",
                        activeMode === m ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                      )}
                    >
                      {m === "text" ? "Text" : "Voice"}
                    </button>
                  ))}
                </div>
              )}

              {/* Text composer */}
              {activeMode === "text" && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-end gap-3 rounded-2xl border border-line bg-bg-elevated p-2 focus-within:border-ink-3 transition-colors">
                    <textarea
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendText(); } }}
                      placeholder="Type your answer… (Enter to send, Shift+Enter for newline)"
                      className="max-h-[160px] flex-1 resize-none bg-transparent p-2 text-[14px] text-ink placeholder:text-ink-4 focus:outline-none"
                    />
                    <Button onClick={sendText} disabled={!input.trim() || streaming} size="md">
                      {streaming ? "…" : "Send"}
                    </Button>
                  </div>
                  <p className="eyebrow text-ink-4 text-center">AI may take a moment to respond between questions</p>
                </div>
              )}

              {/* Voice composer */}
              {activeMode === "voice" && (
                <div className="flex flex-col items-center gap-4 py-2">
                  <button
                    onClick={toggleRecord}
                    disabled={streaming}
                    className={cn(
                      "relative flex h-20 w-20 items-center justify-center rounded-full transition-all duration-300 disabled:opacity-50 focus:outline-none",
                      recording
                        ? "bg-danger scale-110 shadow-[0_0_0_12px_rgba(239,68,68,0.12)]"
                        : "bg-ink hover:scale-105 hover:shadow-[0_0_0_6px_rgba(255,255,255,0.06)]"
                    )}
                    aria-label={recording ? "Stop recording" : "Start recording"}
                  >
                    {recording ? (
                      /* Stop square */
                      <span className="h-6 w-6 rounded bg-white" />
                    ) : (
                      /* Mic icon */
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-bg">
                        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                        <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" />
                      </svg>
                    )}
                    {/* Pulse ring when recording */}
                    {recording && (
                      <span className="absolute inset-0 rounded-full border-2 border-danger opacity-60" style={{ animation: "ping 1.2s cubic-bezier(0,0,0.2,1) infinite" }} />
                    )}
                  </button>

                  <div className="text-center">
                    <p className="text-[13px] text-ink-2">
                      {streaming
                        ? "Interviewer is thinking…"
                        : recording
                          ? "Tap to stop & send your answer"
                          : "Tap to start speaking"}
                    </p>
                    <p className="eyebrow text-ink-4 mt-1">
                      {recording
                        ? `${Math.round(voiceLevel * 100)}% input level · Web Speech API`
                        : "Uses your browser's built-in speech recognition"}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* ── Right panel ─────────────────────────────────────────────────── */}
        <aside className="hidden flex-col border-l border-line bg-bg-elevated lg:flex">
          <div className="flex border-b border-line">
            {["notes", "code"].map((p) => (
              <button
                key={p}
                onClick={() => setPanel(p)}
                className={cn(
                  "flex-1 py-3 eyebrow transition-colors",
                  panel === p ? "bg-bg text-ink border-b-2 border-ink" : "text-ink-3 hover:text-ink"
                )}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {panel === "notes" && (
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Scratchpad. Only you can see this."
                className="h-full w-full resize-none bg-transparent text-[13px] leading-[1.6] text-ink placeholder:text-ink-4 focus:outline-none"
              />
            )}
            {panel === "code" && (
              <div className="flex h-full flex-col">
                <div className="mb-2 flex items-center justify-between">
                  <span className="eyebrow text-ink-4">{code.split("\n").length} lines · {code.length} chars</span>
                  <button
                    onClick={async () => {
                      try { await navigator.clipboard.writeText(code); toast.success("Code copied."); }
                      catch { toast.error("Couldn't copy — select and copy manually."); }
                    }}
                    disabled={!code}
                    className="eyebrow text-ink-3 hover:text-ink transition-colors disabled:opacity-40"
                    title="Copy everything to the clipboard"
                  >
                    Copy
                  </button>
                </div>
                <CodeNotepad value={code} onChange={setCode} />
                <p className="mt-2 eyebrow text-ink-4">Scratchpad — paste your code into the chat to have the AI evaluate it.</p>
              </div>
            )}
          </div>

          {/* Face analysis panel (shown when camera is on and models loaded) */}
          {cameraOn && faceApiReady && (
            <div className="shrink-0 border-t border-line p-4">
              <p className="eyebrow text-ink-4 mb-2">Face analysis · live</p>
              <div className="flex items-center gap-3">
                <div className={cn("h-2 w-2 rounded-full", faceDetected ? "bg-success" : "bg-ink-4")} />
                <span className="text-[12px] text-ink-2">
                  {faceDetected ? "Face detected" : "No face in frame"}
                </span>
                {emotionInfo && (
                  <span className={cn("ml-auto text-[12px] font-medium", emotionInfo.color)}>
                    {emotionInfo.icon} {emotionInfo.label}
                  </span>
                )}
              </div>
              {faceEmotion && (
                <div className="mt-2 h-1 rounded-full bg-bg overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-500"
                    style={{ width: `${Math.round(faceEmotion.score * 100)}%` }}
                  />
                </div>
              )}
              <p className="eyebrow text-ink-4 mt-2">
                Confidence tracked for report · 100% local
              </p>
            </div>
          )}
        </aside>
      </div>

      <style>{`
        @keyframes blink { 50% { opacity: 0; } }
        @keyframes ping {
          75%, 100% { transform: scale(1.8); opacity: 0; }
        }
      `}</style>
    </div>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────
const Message = ({ role, text, userInitials = "ME" }) => {
  if (role === "ai") {
    return (
      <div className="flex gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink">
          <span className="font-mono text-[10px] text-brand-lime">AI</span>
        </div>
        <div className="flex-1">
          <p className="eyebrow text-ink-3 mb-1.5">Interviewer</p>
          <div className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-bg-elevated px-4 py-3 text-[14px] leading-[1.6] text-ink">
            {text}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-end gap-3">
      <div className="flex-1 max-w-[80%]">
        <p className="eyebrow text-ink-3 mb-1.5 text-right">You</p>
        <div className="whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-ink px-4 py-3 text-[14px] leading-[1.6] text-bg">
          {text}
        </div>
      </div>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-lime">
        <span className="font-mono text-[10px] text-black">{userInitials}</span>
      </div>
    </div>
  );
};

const TypingIndicator = () => (
  <div className="flex gap-3">
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink">
      <span className="font-mono text-[10px] text-brand-lime">AI</span>
    </div>
    <div className="rounded-2xl rounded-tl-sm bg-bg-elevated px-4 py-3 flex items-center gap-1.5">
      <span className="h-1.5 w-1.5 rounded-full bg-ink-3 anim-pulse-dot" style={{ animationDelay: "0ms" }} />
      <span className="h-1.5 w-1.5 rounded-full bg-ink-3 anim-pulse-dot" style={{ animationDelay: "150ms" }} />
      <span className="h-1.5 w-1.5 rounded-full bg-ink-3 anim-pulse-dot" style={{ animationDelay: "300ms" }} />
    </div>
  </div>
);
