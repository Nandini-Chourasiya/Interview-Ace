import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { MetaTag } from "@/components/ui/MetaTag";
import { Button } from "@/components/ui/Button";
import { FlipWords } from "@/components/ui/FlipWords";
import { SplitText } from "@/components/ui/SplitText";

const SCENES = [
  { bg: "var(--color-brand-lime)", ink: "#0a0a0a", label: "AI INTERVIEWER" },
  { bg: "var(--color-brand-navy)", ink: "#fafaf7", label: "REAL PROFESSIONALS" },
  { bg: "var(--color-brand-peach)", ink: "#0a0a0a", label: "STRANGER MATCH" },
];

export const Hero = () => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [loopOpen, setLoopOpen] = useState(false);
  useEffect(() => {
    if (!loopOpen) return;
    const onKey = (e) => e.key === "Escape" && setLoopOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loopOpen]);

  useEffect(() => {
    const id = setInterval(() => {
      setSceneIdx((i) => (i + 1) % SCENES.length);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  const scene = SCENES[sceneIdx];

  return (
    <section className="hero-section relative px-6 pb-12 pt-6 lg:px-10 lg:pb-20 lg:pt-10">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-6 flex items-center justify-between gap-4">
          <MetaTag>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success anim-pulse-dot" />
            Now in private beta · India
          </MetaTag>
          <MetaTag>v0.1 — May 2026</MetaTag>
        </div>

        <div
          className="hero-card relative h-[58vh] min-h-[420px] w-full overflow-hidden rounded-3xl transition-colors duration-700 ease-[var(--ease-in-out-quart)]"
          style={{ background: scene.bg, color: scene.ink }}
        >
          <div className="grain" />
          <div className="absolute left-6 top-6 flex items-center gap-2 lg:left-10 lg:top-10">
            <span className="eyebrow inline-flex items-center gap-2 rounded-full border px-3 py-1.5" style={{ borderColor: "currentColor", opacity: 0.7 }}>
              <span className="inline-block h-1.5 w-1.5 rounded-full anim-pulse-dot" style={{ background: "currentColor" }} />
              {scene.label}
            </span>
          </div>

          <div className="absolute right-6 top-6 lg:right-10 lg:top-10">
            <span className="eyebrow" style={{ opacity: 0.6 }}>
              {String(sceneIdx + 1).padStart(2, "0")} / {String(SCENES.length).padStart(2, "0")}
            </span>
          </div>

          <div className="absolute inset-0 flex items-center justify-center">
            {sceneIdx === 0 && <SceneAI />}
            {sceneIdx === 1 && <SceneProfessionals />}
            {sceneIdx === 2 && <SceneStranger />}
          </div>

          <div className="absolute bottom-6 right-6 flex items-center gap-0.5 lg:bottom-10 lg:right-10">
            {SCENES.map((_, i) => (
              <button
                key={i}
                onClick={() => setSceneIdx(i)}
                /* Transparent padding creates a 44×44px minimum touch target */
                className="flex cursor-pointer items-center justify-center px-2 py-5"
                aria-label={`View scene ${i + 1}: ${SCENES[i].label}`}
                aria-pressed={sceneIdx === i}
              >
                <span
                  className="block rounded-full transition-all duration-280"
                  style={{
                    width: sceneIdx === i ? 24 : 6,
                    height: 6,
                    background: "currentColor",
                    opacity: sceneIdx === i ? 0.9 : 0.35,
                  }}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-16">
          <h1 className="display-xl col-span-1 text-[44px] sm:text-[56px] lg:col-span-7 lg:text-[88px]">
            <SplitText text="Practice " />
            <FlipWords
              words={["smarter.", "sharper.", "harder.", "faster."]}
              colors={["var(--color-brand-emerald)", "var(--color-brand-coral)", "var(--color-brand-violet)", "var(--color-brand-emerald)"]}
            />
            <br />
            <span className="text-ink-3"><SplitText text="Land the job." stagger={32} /></span>
          </h1>

          <div data-reveal style={{ "--reveal-delay": "120ms" }} className="col-span-1 flex flex-col justify-end lg:col-span-5">
            <p className="text-[17px] leading-[1.6] text-ink-2 lg:text-[18px]">
              InterviewAce is the practice loop developers don&rsquo;t get anywhere else.
              Mock interviews with AI, real senior engineers, and anonymous peers — with
              feedback sharp enough to actually change how you answer.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to="/signup">
                <Button size="lg" iconRight={<Arrow />}>Start practicing</Button>
              </Link>
              <Link to="/waitlist">
                <Button variant="outline" size="lg">Join waitlist</Button>
              </Link>
            </div>
            <div className="mt-3">
              <button
                onClick={() => setLoopOpen(true)}
                className="inline-flex items-center gap-2 text-[13.5px] text-ink-3 hover:text-ink transition-colors underline-offset-4 hover:underline"
              >
                <Play />
                Watch the loop
              </button>
            </div>
            <div className="mt-8 flex items-center gap-4">
              <AvatarStack />
              <span className="eyebrow text-ink-3">Private beta · India · 1,247 on waitlist</span>
            </div>
          </div>
        </div>
      </div>
      {loopOpen && typeof document !== "undefined" && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product walkthrough"
          onClick={() => setLoopOpen(false)}
          className="modal-backdrop fixed inset-0 z-[9996] flex items-center justify-center bg-black/60 p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-panel relative w-full max-w-[960px] overflow-hidden rounded-3xl border border-line bg-bg shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]"
          >
            <button
              onClick={() => setLoopOpen(false)}
              className="absolute right-4 top-4 z-10 pill flex h-8 w-8 items-center justify-center border border-line bg-bg-elevated/90 backdrop-blur hover:border-line-strong"
              aria-label="Close walkthrough"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>

            {/* ── Animated product demo ─────────────────────────────────── */}
            <div className="relative bg-[#0a0a0a] overflow-hidden" style={{ minHeight: 360 }}>
              <div className="absolute inset-0 bg-grid opacity-[0.08]" />
              <div className="absolute -right-40 -top-40 h-96 w-96 rounded-full opacity-20"
                style={{ background: "radial-gradient(circle, var(--color-brand-lime) 0%, transparent 65%)" }} />

              <div className="relative grid grid-cols-1 gap-0 lg:grid-cols-3 h-full">
                {/* Step 1 */}
                <div className="flex flex-col items-center justify-center gap-4 p-8 border-b border-white/10 lg:border-b-0 lg:border-r">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-lime text-[#0a0a0a] font-mono font-bold">1</div>
                  <div className="text-center">
                    <p className="text-white font-medium text-[15px]">Pick your domain</p>
                    <p className="mt-1 text-white/50 text-[12.5px] leading-[1.5]">DSA · System Design · Behavioral · Frontend · Backend · ML</p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 w-full max-w-[180px]">
                    {["DSA", "SysD", "Beh.", "FE", "BE", "ML"].map((d, i) => (
                      <div key={d} className="rounded-lg text-center py-1.5 text-[11px] font-mono"
                        style={{ background: i === 0 ? "#d6f33d" : "rgba(255,255,255,0.08)", color: i === 0 ? "#0a0a0a" : "rgba(255,255,255,0.7)" }}>
                        {d}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Step 2 */}
                <div className="flex flex-col items-center justify-center gap-4 p-8 border-b border-white/10 lg:border-b-0 lg:border-r">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-lime text-[#0a0a0a] font-mono font-bold">2</div>
                  <div className="text-center">
                    <p className="text-white font-medium text-[15px]">AI interviews you</p>
                    <p className="mt-1 text-white/50 text-[12.5px] leading-[1.5]">GPT-4o. Follows up. Scores every answer live.</p>
                  </div>
                  <div className="w-full max-w-[220px] rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                    <div className="flex gap-2">
                      <div className="h-5 w-5 shrink-0 rounded-full bg-brand-lime flex items-center justify-center">
                        <span className="font-mono text-[7px] text-[#0a0a0a] font-bold">AI</span>
                      </div>
                      <div className="rounded-lg bg-white/8 px-2 py-1.5 text-[10.5px] text-white/80 flex-1">
                        Walk me through designing a rate limiter…
                      </div>
                    </div>
                    <div className="flex gap-2 pl-7">
                      <div className="rounded-lg bg-brand-lime/20 px-2 py-1.5 text-[10.5px] text-white/80 flex-1">
                        I'd use token bucket because…
                      </div>
                    </div>
                    <div className="flex gap-1 pl-7 items-center">
                      {[0,150,300].map(d => (
                        <span key={d} className="h-1 w-1 rounded-full bg-white/40 anim-pulse-dot" style={{ animationDelay: `${d}ms` }} />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="flex flex-col items-center justify-center gap-4 p-8">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-lime text-[#0a0a0a] font-mono font-bold">3</div>
                  <div className="text-center">
                    <p className="text-white font-medium text-[15px]">Get your report</p>
                    <p className="mt-1 text-white/50 text-[12.5px] leading-[1.5]">Score · breakdown · 7-day study plan.</p>
                  </div>
                  <div className="w-full max-w-[180px] space-y-1.5">
                    {[{ label: "Overall", score: 84, color: "#d6f33d" }, { label: "Tech depth", score: 79, color: "#178a5a" }, { label: "Communication", score: 91, color: "#b8a3ff" }].map(s => (
                      <div key={s.label}>
                        <div className="flex justify-between mb-0.5">
                          <span className="text-[10px] text-white/60">{s.label}</span>
                          <span className="font-mono text-[10px] text-white/70">{s.score}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${s.score}%`, backgroundColor: s.color }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="grid grid-cols-3 gap-px bg-line">
              {[
                { step: "Step 1", l: "Sign up & pick a domain" },
                { step: "Step 2", l: "AI interview — 15 to 60 min" },
                { step: "Step 3", l: "Scored report + study plan" },
              ].map((c) => (
                <div key={c.step} className="bg-bg-elevated p-4">
                  <p className="eyebrow text-ink-4">{c.step}</p>
                  <p className="mt-1 text-[13px] text-ink">{c.l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
};

const Arrow = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);

const Play = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor">
    <path d="M4 2.5v11l9-5.5z" />
  </svg>
);

const AvatarStack = () => {
  const stack = ["#15163b", "#178a5a", "#ff8676", "#b8a3ff"];
  return (
    <div className="flex -space-x-2">
      {stack.map((bg, i) => (
        <div key={i} className="h-7 w-7 rounded-full border-2 border-bg" style={{ background: bg }} />
      ))}
    </div>
  );
};

const SceneAI = () => (
  <div className="relative flex items-center justify-center">
    <div className="relative w-[min(540px,80vw)] rounded-2xl border border-black/15 bg-white/90 p-5 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.25)]">
      <div className="flex items-center justify-between border-b border-black/10 pb-3">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-[#ff5e57]" />
          <div className="h-2 w-2 rounded-full bg-[#ffbd2e]" />
          <div className="h-2 w-2 rounded-full bg-[#28c840]" />
        </div>
        <span className="eyebrow text-black/50">SESSION · 14:32</span>
      </div>
      <div className="mt-4 space-y-3">
        <div className="flex gap-2.5">
          <div className="h-6 w-6 shrink-0 rounded-full bg-black flex items-center justify-center">
            <span className="text-[9px] font-mono text-[#d6f33d]">AI</span>
          </div>
          <div className="rounded-xl rounded-tl-sm bg-black/[0.04] px-3 py-2 text-[13px] text-black/85">
            Walk me through how you&rsquo;d design a rate limiter for an API gateway.
          </div>
        </div>
        <div className="flex gap-2.5 pl-8">
          <div className="rounded-xl rounded-tr-sm bg-black px-3 py-2 text-[13px] text-white">
            I&rsquo;d start with the token bucket algorithm because&hellip;
          </div>
        </div>
        <div className="flex gap-2.5">
          <div className="h-6 w-6 shrink-0 rounded-full bg-black flex items-center justify-center">
            <span className="text-[9px] font-mono text-[#d6f33d]">AI</span>
          </div>
          <div className="flex items-center gap-1 rounded-xl rounded-tl-sm bg-black/[0.04] px-3 py-2">
            <span className="h-1.5 w-1.5 rounded-full bg-black/40 anim-pulse-dot" style={{ animationDelay: "0ms" }} />
            <span className="h-1.5 w-1.5 rounded-full bg-black/40 anim-pulse-dot" style={{ animationDelay: "150ms" }} />
            <span className="h-1.5 w-1.5 rounded-full bg-black/40 anim-pulse-dot" style={{ animationDelay: "300ms" }} />
          </div>
        </div>
      </div>
    </div>
  </div>
);

const SceneProfessionals = () => (
  <div className="relative flex items-center justify-center">
    <div className="grid grid-cols-3 gap-3 [transform:perspective(800px)_rotateX(8deg)]">
      {[
        { name: "Priya R.", role: "Staff @ Stripe", color: "#d6f33d" },
        { name: "Marcus L.", role: "Senior @ Linear", color: "#ffb59a" },
        { name: "Sofia A.", role: "ML @ Hugging Face", color: "#b8a3ff" },
        { name: "Daniel O.", role: "EM @ Datadog", color: "#fafaf7" },
        { name: "Hana S.", role: "Design @ Figma", color: "#178a5a" },
        { name: "Arjun M.", role: "GM @ Google", color: "#ff8676" },
      ].map((p, i) => (
        <div key={i} className="w-[150px] rounded-xl border border-white/15 bg-white/5 p-3 backdrop-blur" style={{ animation: `fadeUp 600ms ${i * 80}ms var(--ease-out-quart) both` }}>
          <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-medium" style={{ background: p.color, color: "#0a0a0a" }}>
            {p.name.split(" ").map((x) => x[0]).join("")}
          </div>
          <div className="text-[12.5px] font-medium leading-tight text-white">{p.name}</div>
          <div className="mt-0.5 text-[10.5px] text-white/60">{p.role}</div>
        </div>
      ))}
    </div>
  </div>
);

const SceneStranger = () => (
  <div className="relative flex items-center justify-center gap-12">
    <div className="flex flex-col items-center gap-3">
      <div className="relative">
        <div className="h-20 w-20 rounded-full bg-black/85" />
        <div className="absolute inset-[-8px] rounded-full border border-black/30 anim-spin-slow" />
      </div>
      <span className="eyebrow">You</span>
    </div>
    <div className="flex flex-col items-center gap-2 text-black/70">
      <span className="display text-[24px]">~</span>
      <span className="eyebrow">~38s wait</span>
      <div className="flex gap-1">
        <span className="h-1 w-1 rounded-full bg-black anim-pulse-dot" style={{ animationDelay: "0ms" }} />
        <span className="h-1 w-1 rounded-full bg-black anim-pulse-dot" style={{ animationDelay: "200ms" }} />
        <span className="h-1 w-1 rounded-full bg-black anim-pulse-dot" style={{ animationDelay: "400ms" }} />
      </div>
    </div>
    <div className="flex flex-col items-center gap-3">
      <div className="relative">
        <div className="h-20 w-20 rounded-full bg-black/40 backdrop-blur" />
        <div className="absolute inset-[-8px] rounded-full border border-black/30" />
      </div>
      <span className="eyebrow">Stranger</span>
    </div>
  </div>
);
