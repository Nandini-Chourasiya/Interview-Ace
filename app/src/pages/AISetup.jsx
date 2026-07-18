import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/components/ui/Toast";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { ChipSingle } from "@/components/ui/ChipSelect";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";

const DOMAINS = [
  { id: "dsa", label: "DSA", color: "#ff8676", icon: "<>" },
  { id: "sysd", label: "System Design", color: "#d6f33d", icon: "▥" },
  { id: "frontend", label: "Frontend", color: "#ffb59a", icon: "▢" },
  { id: "backend", label: "Backend", color: "#178a5a", icon: "≣" },
  { id: "ml", label: "ML / AI", color: "#b8a3ff", icon: "✦" },
  { id: "behavioral", label: "Behavioral", color: "#15163b", icon: "◐" },
];

const COMPANY_LEVELS = ["Startup", "Mid-sized", "Tier-2 (Razorpay, Swiggy)", "Tier-1 (Stripe, Linear)", "FAANG"];
const DIFFICULTIES = ["Easy", "Medium", "Hard", "Brutal"];
const DURATIONS = ["15 min", "30 min", "45 min", "60 min"];
const TARGET_ROLES = [
  "Software Engineer",
  "Java Developer",
  "Spring Boot Developer",
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "React Developer",
  "Python Developer",
  "Data Analyst",
  "Data Scientist",
  "Machine Learning Engineer",
  "DevOps Engineer",
  "Cloud Engineer",
  "Cyber Security Analyst",
  "UI/UX Designer",
  "Product Manager",
  "Business Analyst",
  "HR Interview",
  "System Design Interview",
  "Database Developer",
  "Android Developer",
  "iOS Developer",
];
const MODES = [
  { id: "text", title: "Text", desc: "Type your answers. Best for thinking time and code-heavy interviews.", icon: "T" },
  { id: "voice", title: "Voice", desc: "Speak naturally. AI transcribes and responds. Closest to real interviews.", icon: "♪" },
  { id: "both", title: "Voice + Text", desc: "Switch as you go. Voice for behavioral, text for code.", icon: "⊕" },
];

export const AISetup = () => {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [config, setConfig] = useState({ domain: null, role: "", level: null, difficulty: "Medium", duration: "45 min", mode: "text", camera: false });
  // Creating the session takes a few seconds (the AI writes the first
  // question). Without this guard every extra click created ANOTHER session.
  // The ref is the real gate — state alone is async, so rapid same-tick
  // clicks would all pass an `if (starting)` check before React re-renders.
  const startingRef = useRef(false);
  const [starting, setStarting] = useState(false);

  const update = (patch) => setConfig((c) => ({ ...c, ...patch }));

  const canAdvance = () => {
    if (step === 0) return !!config.domain;
    if (step === 1) return !!config.role && !!config.level;
    return true;
  };

  const start = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    try {
      const domainLabel = DOMAINS.find((d) => d.id === config.domain)?.label || "DSA";
      // Estimate questions based on duration: ~5-7 min per question
      // Set high count so session duration (not question count) is the limit
      const durationMin = parseInt(config.duration) || 45;
      const qCount = Math.max(50, Math.ceil(durationMin / 4)); // Min 50, ~4 min per Q average
      const res = await api.post("/api/ai/sessions", {
        domain: domainLabel,
        targetLevel: config.role || config.level || "Mid",
        difficulty: (config.difficulty || "Medium").toUpperCase(),
        questionCount: qCount,
      });
      nav(`/interview/ai/room/${res.sessionId}`, { state: { config, firstQuestion: res.nextQuestion, totalQuestions: res.totalQuestions } });
    } catch (e) {
      toast.error(`Couldn't start session: ${e.message || "Please try again."}`);
      startingRef.current = false; // allow a retry only after the failure surfaced
      setStarting(false);
    }
  };

  return (
    <AppShell role="developer" title="AI Interview" subtitle="Calibrate the rubric, start the session.">
      <div className="mx-auto max-w-[920px]">
        {/* Step indicator */}
        <div className="mb-10 flex items-center gap-3">
          {["Pick a domain", "Set the role", "Choose mode"].map((label, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className={cn("flex h-7 w-7 items-center justify-center rounded-full border text-[12px] font-mono transition-all", i === step ? "border-ink bg-ink text-bg" : i < step ? "border-success bg-success text-white" : "border-line text-ink-3")}>
                {i < step ? "✓" : i + 1}
              </div>
              <span className={cn("eyebrow", i === step ? "text-ink" : "text-ink-3")}>{label}</span>
              {i < 2 && <div className="h-px w-8 bg-line" />}
            </div>
          ))}
        </div>

        {step === 0 && (
          <div className="anim-fade-up">
            <MetaTag>Step 1</MetaTag>
            <h2 className="display-xl mt-3 text-[36px] leading-[1.05] lg:text-[48px]">What are we drilling today?</h2>
            <p className="mt-3 text-[15px] text-ink-2">Each domain has its own question bank, rubric, and AI persona.</p>

            <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
              {DOMAINS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => update({ domain: d.id })}
                  className={cn("group relative overflow-hidden rounded-2xl p-5 text-left transition-all duration-200", config.domain === d.id ? "scale-[1.02] shadow-[0_20px_40px_-15px_rgba(0,0,0,0.2)]" : "hover:scale-[1.01]")}
                  style={{ background: d.color, color: d.color === "#15163b" || d.color === "#178a5a" ? "#fafaf7" : "#0a0a0a", outline: config.domain === d.id ? `2px solid ${d.color === "#15163b" || d.color === "#178a5a" ? "#fafaf7" : "#0a0a0a"}` : "none", outlineOffset: -6 }}
                >
                  <div className="absolute inset-0 bg-grid opacity-15" />
                  <div className="relative">
                    <div className="display text-[32px] leading-none">{d.icon}</div>
                    <p className="mt-6 display text-[19px]">{d.label}</p>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-10 flex justify-end">
              <Button size="lg" disabled={!canAdvance()} onClick={() => setStep(1)} iconRight={<Arrow />}>Continue</Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="anim-fade-up flex flex-col gap-6">
            <div>
              <MetaTag>Step 2</MetaTag>
              <h2 className="display-xl mt-3 text-[36px] leading-[1.05] lg:text-[48px]">Calibrate the rubric.</h2>
              <p className="mt-3 text-[15px] text-ink-2">The AI tunes its expectations to the role and company level.</p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="target-role" className="eyebrow text-ink-3">Target role</label>
              <div className="relative">
                <select
                  id="target-role"
                  value={config.role}
                  onChange={(e) => update({ role: e.target.value })}
                  className={cn(
                    "w-full appearance-none rounded-xl border border-line bg-bg-elevated px-3.5 py-3 pr-10 text-[14px] focus:outline-none focus:border-ink-3 transition-colors cursor-pointer",
                    config.role ? "text-ink" : "text-ink-4"
                  )}
                >
                  <option value="" disabled>Select your target role…</option>
                  {TARGET_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink-3">
                  <path d="M3 6l5 5 5-5" />
                </svg>
              </div>
              <p className="text-[12px] leading-[1.4] text-ink-3">Questions and your report are tailored to this role.</p>
            </div>
            <ChipSingle label="Company level" options={COMPANY_LEVELS} value={config.level} onChange={(v) => update({ level: v })} />
            <ChipSingle label="Difficulty" options={DIFFICULTIES} value={config.difficulty} onChange={(v) => update({ difficulty: v })} />
            <ChipSingle label="Duration" options={DURATIONS} value={config.duration} onChange={(v) => update({ duration: v })} />

            <div className="mt-4 flex items-center justify-between">
              <Button variant="outline" onClick={() => setStep(0)}>← Back</Button>
              <Button size="lg" disabled={!canAdvance()} onClick={() => setStep(2)} iconRight={<Arrow />}>Continue</Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="anim-fade-up flex flex-col gap-6">
            <div>
              <MetaTag>Step 3</MetaTag>
              <h2 className="display-xl mt-3 text-[36px] leading-[1.05] lg:text-[48px]">How will you respond?</h2>
              <p className="mt-3 text-[15px] text-ink-2">Voice mode is closest to real interview pressure. Text mode gives you thinking time.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => update({ mode: m.id })}
                  className={cn("rounded-2xl border bg-bg-elevated p-5 text-left transition-all", config.mode === m.id ? "border-ink shadow-[0_8px_24px_-12px_rgba(0,0,0,0.18)]" : "border-line hover:border-line-strong")}
                >
                  <div className="display text-[28px]">{m.icon}</div>
                  <p className="mt-3 display text-[17px]">{m.title}</p>
                  <p className="mt-1.5 text-[12.5px] leading-[1.5] text-ink-3">{m.desc}</p>
                </button>
              ))}
            </div>

            <label className="flex items-start gap-3 mt-2 cursor-pointer rounded-xl border border-line p-4">
              <input type="checkbox" checked={config.camera} onChange={(e) => update({ camera: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--ink)]" />
              <div>
                <p className="text-[14px] font-medium text-ink">Enable camera</p>
                <p className="mt-1 text-[12.5px] text-ink-3">Lets us include facial-expression and eye-contact analysis in your report. Stays on your device — nothing recorded server-side without consent.</p>
              </div>
            </label>

            <div className="mt-4 flex items-center justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>← Back</Button>
              <Button size="lg" onClick={start} disabled={starting} iconRight={starting ? undefined : <Arrow />}>
                {starting ? "Starting your interview…" : "I’m ready"}
              </Button>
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
