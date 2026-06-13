import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MetaTag } from "@/components/ui/MetaTag";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { setRole as persistRole } from "@/hooks/useRole";

const ROLES = [
  {
    id: "developer",
    eyebrow: "FOR DEVELOPERS",
    title: "I'm learning & practicing.",
    desc: "Drill with AI, book real pros, match with strangers. Track every score.",
    bullets: ["3 free AI interviews / month", "Browse 500+ verified pros", "Stranger matching in ~30s"],
    color: "var(--color-brand-lime)",
    ink: "#0a0a0a",
    to: "/onboarding/developer",
  },
  {
    id: "professional",
    eyebrow: "FOR PROFESSIONALS",
    title: "I'm an expert & mentor.",
    desc: "Take paid mock interviews on your schedule. Build reputation. Get paid via Razorpay.",
    bullets: ["Set your own rate & hours", "Filtered request queue", "Direct Razorpay payouts"],
    color: "var(--color-brand-navy)",
    ink: "#fafaf7",
    to: "/onboarding/professional",
  },
];

export const Signup = () => {
  const nav = useNavigate();
  const [selected, setSelected] = useState(null);

  return (
    <main className="min-h-screen bg-bg text-ink">
      <header className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/"><Logo size="lg" /></Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/login" className="eyebrow text-ink-3 hover:text-ink transition-colors">Sign in →</Link>
        </div>
      </header>

      <section className="px-6 py-12 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-[1100px]">
          <div className="mb-10 lg:mb-14">
            <MetaTag>Sign up · Step 1 of 2</MetaTag>
            <h1 className="display-xl mt-5 text-[44px] leading-[0.98] lg:text-[80px]">
              How will you use<br />
              <span className="text-ink-3">InterviewAce?</span>
            </h1>
            <p className="mt-5 max-w-[520px] text-[16px] leading-[1.55] text-ink-2">
              Pick your side of the loop. You can always create the other later, but onboarding is tailored.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {ROLES.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelected(r.id)}
                className={cn(
                  "group relative flex flex-col gap-8 overflow-hidden rounded-3xl p-8 text-left transition-all duration-280 lg:p-10",
                  selected === r.id ? "scale-[1.01] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.25)]" : "hover:scale-[1.005]"
                )}
                style={{ background: r.color, color: r.ink, outline: selected === r.id ? `2px solid ${r.ink}` : "none", outlineOffset: -8 }}
              >
                <div className="absolute inset-0 bg-grid opacity-[0.15]" />
                <div className="relative flex items-center justify-between">
                  <MetaTag className="!text-current opacity-70">{r.eyebrow}</MetaTag>
                  <div className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full border transition-all",
                    selected === r.id ? "border-current bg-current" : "border-current/50"
                  )}>
                    {selected === r.id && (
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={r.color} strokeWidth="3.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>
                    )}
                  </div>
                </div>

                <div className="relative">
                  <h2 className="display-xl text-[36px] leading-[1] lg:text-[44px]">{r.title}</h2>
                  <p className="mt-4 text-[14.5px] leading-[1.55] opacity-75">{r.desc}</p>
                </div>

                <ul className="relative space-y-2.5">
                  {r.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-[13.5px] opacity-85">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5"/></svg>
                      {b}
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>

          <div className="mt-10 flex items-center justify-between">
            <Link to="/" className="eyebrow text-ink-3 hover:text-ink transition-colors">← Back</Link>
            <Button
              size="lg"
              disabled={!selected}
              onClick={() => { if (!selected) return; persistRole(selected); nav(ROLES.find((r) => r.id === selected).to); }}
              iconRight={<Arrow />}
            >
              Continue
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
};

const Arrow = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);
