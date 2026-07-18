import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { ChipSingle } from "@/components/ui/ChipSelect";
import { Avatar } from "@/components/ui/Avatar";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { subscribe } from "@/lib/stomp";
import { toast } from "@/components/ui/Toast";

const DOMAINS = ["Any", "DSA", "System Design", "Frontend", "Backend", "ML", "Behavioral"];

// The server lowercases the queue domain ("System Design" → "system design");
// map it back to its display label. "any" reads as "Any domain".
const prettyDomain = (d) => {
  if (!d) return null;
  if (d.toLowerCase() === "any") return "Any domain";
  return DOMAINS.find((x) => x.toLowerCase() === d.toLowerCase()) || d;
};

// Deferred queue-leave timer. React StrictMode double-invokes effects
// (join → cleanup→DELETE → join). If the DELETE fires it removes us from the
// matchmaking queue while the UI still shows "searching" — so we never match.
// We DEFER the leave so the immediate re-mount cancels it; a genuine
// unmount/cancel still leaves after the delay.
let pendingQueueLeave = null;
const cancelPendingQueueLeave = () => {
  if (pendingQueueLeave) { clearTimeout(pendingQueueLeave); pendingQueueLeave = null; }
};

const initialsOf = (n) =>
  (n || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "??";

export const StrangerMatch = () => {
  const nav = useNavigate();
  const { user } = useAuth();
  const [phase, setPhase] = useState("pre"); // pre | queue | matched
  const [domain, setDomain] = useState("Any");
  const [waitSec, setWaitSec] = useState(0);
  const [countdown, setCountdown] = useState(10);

  const [matchedSession, setMatchedSession] = useState(null);
  // Real platform numbers — no fabricated marketing metrics.
  const [liveStats, setLiveStats] = useState({ waiting: 0, online: 0 });

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        // Both numbers come from /api/stranger/stats: queue depth plus users
        // active in the last few minutes (real-time presence, not the
        // lifetime registered count).
        const q = await api.get("/api/stranger/stats").catch(() => ({}));
        if (!cancelled) setLiveStats({ waiting: q.waiting ?? 0, online: q.online ?? 0 });
      } catch { /* cosmetic */ }
    };
    tick();
    const id = setInterval(tick, 15_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);
  const unsubRef = useRef(null);

  // Give up after this long with nobody to pair with — better an honest
  // "no one's online" than an endless spinner.
  const SEARCH_TIMEOUT_SEC = 30;

  useEffect(() => {
    if (phase !== "queue") return;
    setWaitSec(0); // fresh search — never resume the previous search's clock
    const id = setInterval(() => setWaitSec((s) => s + 1), 1000);
    let cancelled = false;
    let pollId = null;
    let timeoutId = null;

    // A re-mount (StrictMode) cancels any pending leave from the prior cleanup.
    cancelPendingQueueLeave();

    const onMatched = (m) => {
      if (cancelled || !m) return;
      cancelPendingQueueLeave();
      clearTimeout(timeoutId);
      setMatchedSession(m);
      setCountdown(10); // fresh auto-join window, also after a Skip → re-match
      setPhase("matched");
    };

    // No partner within the window → leave the queue and say so honestly.
    timeoutId = setTimeout(() => {
      if (cancelled) return;
      cancelled = true;
      if (pollId) clearInterval(pollId);
      unsubRef.current?.();
      api.del("/api/stranger/queue").catch(() => {});
      toast.info("No one is online right now — please try again in a while.");
      setPhase("pre");
    }, SEARCH_TIMEOUT_SEC * 1000);

    (async () => {
      try {
        // Fast path: WebSocket push when the other side joins.
        unsubRef.current = await subscribe("/user/queue/match-found", onMatched);

        const res = await api.post("/api/stranger/queue", { domain });
        if (res.sessionId) {
          // Instant match — server already paired us with a waiter.
          onMatched(res);
          return;
        }

        // Reliability fallback: poll the queue status. If the socket push is
        // ever missed (reconnect window), the server remembers the match for
        // 2 minutes and reports it here — the user can never spin forever.
        pollId = setInterval(async () => {
          try {
            const st = await api.get("/api/stranger/status");
            if (cancelled) return;
            if (st.sessionId) {
              onMatched(st);
            } else if (st.queued === false) {
              // We silently fell out of the queue (e.g. server restart) — rejoin.
              const rejoin = await api.post("/api/stranger/queue", { domain });
              if (rejoin.sessionId) onMatched(rejoin);
            }
          } catch { /* transient — next tick retries */ }
        }, 2500);
      } catch (e) {
        // Surface the failure instead of spinning forever on a dead search.
        if (!cancelled) {
          toast.error(`Couldn't join matchmaking: ${e.message || "try again"}`);
          setPhase("pre");
        }
      }
    })();

    return () => {
      cancelled = true;
      clearInterval(id);
      clearTimeout(timeoutId);
      if (pollId) clearInterval(pollId);
      unsubRef.current?.();
      // Defer the leave — a quick remount cancels it; a real exit lets it run.
      cancelPendingQueueLeave();
      pendingQueueLeave = setTimeout(() => {
        api.del("/api/stranger/queue").catch(() => {});
        pendingQueueLeave = null;
      }, 1200);
    };
  }, [phase, domain]);

  useEffect(() => {
    if (phase !== "matched") return;
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === "matched" && countdown === 0 && matchedSession) {
      // Navigate using the NUMERIC session id so the LiveRoom can derive the
      // correct STOMP topics. The room hash (rm-xxxx) is not numeric.
      nav(`/interview/room/${matchedSession.sessionId}`, {
        state: {
          opponentName: matchedSession.opponentName,
          opponentAvatarUrl: matchedSession.opponentAvatarUrl,
          opponentUserId: matchedSession.opponentUserId,
          sessionId: matchedSession.sessionId,
          roomCode: matchedSession.roomCode,
          domain: matchedSession.domain,
          isStranger: true,
        },
      });
    }
  }, [phase, countdown, nav, matchedSession]);

  return (
    <AppShell role="developer" title="Stranger match" subtitle="Two strangers. One problem. ~30s wait.">
      <div className="mx-auto flex max-w-[640px] flex-col items-center justify-center py-10 lg:py-20">
        {phase === "pre" && (
          <div className="w-full anim-fade-up">
            <MetaTag>Find a peer</MetaTag>
            <h1 className="display-xl mt-3 text-[40px] leading-[1.05] lg:text-[56px]">Match me with<br /><span className="text-ink-3">someone real.</span></h1>
            <p className="mt-4 max-w-[480px] text-[15px] leading-[1.55] text-ink-2">We&rsquo;ll find someone working on similar skills. You take turns interviewing each other for 30 min each. No video unless you both opt in.</p>

            <div className="mt-10 flex flex-col gap-6">
              <ChipSingle label="Domain preference" options={DOMAINS} value={domain} onChange={setDomain} />
            </div>

            <div className="mt-10 flex flex-col gap-4 rounded-2xl border border-line bg-bg-elevated p-4 lg:flex-row lg:items-center lg:justify-between lg:gap-0">
              <div>
                <p className="eyebrow text-ink-3">Searching right now</p>
                <p className="display mt-1 text-[20px]">{liveStats.waiting}</p>
              </div>
              <div className="lg:text-right">
                <p className="eyebrow text-ink-3">Online now</p>
                <p className="display mt-1 text-[20px]">{liveStats.online.toLocaleString()}</p>
              </div>
              <Button size="lg" onClick={() => setPhase("queue")} iconRight={<Arrow />} className="w-full lg:w-auto">Find a partner</Button>
            </div>
          </div>
        )}

        {phase === "queue" && (
          <div className="flex w-full flex-col items-center text-center anim-fade-up">
            <div className="relative h-48 w-48 mb-8">
              <svg width="192" height="192" viewBox="0 0 192 192" className="anim-spin-slow">
                <circle cx="96" cy="96" r="84" fill="none" stroke="var(--line)" strokeWidth="3" />
                <circle cx="96" cy="96" r="84" fill="none" stroke="var(--ink)" strokeWidth="3" strokeDasharray="528" strokeDashoffset="396" strokeLinecap="round" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <p className="eyebrow text-ink-3">SEARCHING</p>
                <p className="display mt-1 text-[36px] tabular-nums">{waitSec}s</p>
              </div>
            </div>
            <MetaTag>Looking for someone working on {domain === "Any" ? "similar skills" : domain}</MetaTag>
            <h2 className="display mt-3 text-[24px] lg:text-[32px]">Finding your match…</h2>
            <p className="mt-3 max-w-[420px] text-[14px] text-ink-2">We&rsquo;re scoring on skill overlap, experience level, and timezone. Hold tight.</p>

            <div className="mt-8 grid grid-cols-2 gap-3 w-full max-w-[420px]">
              {[domain === "Any" ? "Any domain" : domain, "~30s wait"].map((s) => (
                <div key={s} className="rounded-xl border border-line bg-bg-elevated p-3 text-center text-[12.5px] text-ink-2">
                  <p className="eyebrow text-ink-3">Match on</p>
                  <p className="mt-1 font-medium text-ink">{s}</p>
                </div>
              ))}
            </div>

            <button onClick={() => { setPhase("pre"); setWaitSec(0); }} className="mt-10 eyebrow text-ink-3 hover:text-ink transition-colors">Cancel search</button>
          </div>
        )}

        {phase === "matched" && (
          <div className="w-full anim-fade-up">
            <div className="rounded-3xl border-2 border-brand-emerald bg-brand-emerald/[0.08] p-8 text-center lg:p-12">
              <MetaTag className="text-brand-emerald">MATCH FOUND</MetaTag>
              <div className="mt-6 flex items-center justify-center gap-6">
                <div className="flex flex-col items-center gap-2">
                  <Avatar initials={initialsOf(user?.name)} color="var(--color-brand-lime)" size="xl" online />
                  <span className="text-[12.5px] text-ink-2">You</span>
                </div>
                <div className="flex flex-col items-center gap-1 text-ink-3">
                  <span className="display text-[28px]">↔</span>
                  <span className="eyebrow text-success">matched</span>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <Avatar initials={initialsOf(matchedSession?.opponentName)} color="var(--color-brand-violet)" size="xl" online />
                  <span className="text-[12.5px] text-ink-2">{matchedSession?.opponentName || "Your match"}</span>
                </div>
              </div>
              <h2 className="display-xl mt-6 text-[36px] leading-[1.05]">Say hi to your match.</h2>
              <p className="mt-3 text-[14.5px] text-ink-2">Anonymous unless you both opt in mid-session.</p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {[prettyDomain(matchedSession?.domain)].filter(Boolean).map((s) => (
                  <span key={s} className="pill border border-success/40 bg-success/10 px-3 py-1 text-[12px] text-success">{s}</span>
                ))}
              </div>

              <div className="relative mx-auto mt-10 h-16 w-16">
                <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90">
                  <circle cx="32" cy="32" r="28" fill="none" stroke="var(--line)" strokeWidth="3" />
                  <circle cx="32" cy="32" r="28" fill="none" stroke="var(--color-brand-emerald)" strokeWidth="3" strokeDasharray={2 * Math.PI * 28} strokeDashoffset={(2 * Math.PI * 28) * (1 - countdown / 10)} strokeLinecap="round" style={{ transition: "stroke-dashoffset 1s linear" }} />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center font-mono text-[18px] tabular-nums text-ink">{countdown}</div>
              </div>

              <div className="mt-6 flex justify-center gap-3">
                {/* Skip = look for a different partner: drop this match and go
                    straight back into the queue (a fresh join discards the old
                    match server-side), instead of bouncing to the setup screen. */}
                <Button variant="outline" onClick={() => { setMatchedSession(null); setCountdown(10); setPhase("queue"); }}>
                  Skip — find another
                </Button>
                <Button onClick={() => nav(`/interview/room/${matchedSession?.sessionId}`, {
                  state: {
                    opponentName: matchedSession?.opponentName,
                    opponentAvatarUrl: matchedSession?.opponentAvatarUrl,
                    opponentUserId: matchedSession?.opponentUserId,
                    sessionId: matchedSession?.sessionId,
                    roomCode: matchedSession?.roomCode,
                    domain: matchedSession?.domain,
                    isStranger: true,
                  },
                })}>Join now →</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};

const Arrow = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);
