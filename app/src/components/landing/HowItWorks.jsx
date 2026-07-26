import { useState } from "react";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";

const FLOWS = {
  developer: [
    { n: "01", t: "Build your profile", d: "Skills, target role, resume. Takes 4 minutes." },
    { n: "02", t: "Pick your weapon", d: "AI 24/7, a real expert, or anonymous peer match — depending on what you need today." },
    { n: "03", t: "Read your report", d: "5-dimension breakdown, per-question evaluation, study roadmap." },
    { n: "04", t: "Repeat until ready", d: "Streaks, XP, leaderboard rank. The loop you don't get from passive practice." },
  ],
  professional: [
    { n: "01", t: "Apply & get verified", d: "Share your profile, current employer, and domain experience. Every application is reviewed before approval." },
    { n: "02", t: "Set your terms", d: "Hourly rate, weekly availability, domains you'll interview in." },
    { n: "03", t: "Accept the right requests", d: "Filtered queue. You see who's applying and why before you commit." },
    { n: "04", t: "Earn and build reputation", d: "Razorpay payouts after every session. Reviews and ratings build your bench." },
  ],
};

export const HowItWorks = () => {
  const [tab, setTab] = useState("developer");
  const steps = FLOWS[tab];

  return (
    <section id="how" className="px-6 py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-12 grid grid-cols-1 gap-8 lg:mb-16 lg:grid-cols-12">
          <div className="lg:col-span-3"><MetaTag>How it works</MetaTag></div>
          <div data-reveal className="lg:col-span-9">
            <h2 className="display text-[36px] leading-[1.02] lg:text-[64px]">
              Two sides.<br />
              <span className="text-ink-3">One loop.</span>
            </h2>
            <div className="mt-8 inline-flex rounded-full border border-line p-1">
              {["developer", "professional"].map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  aria-pressed={tab === t}
                  className={cn(
                    "eyebrow rounded-full px-5 py-2.5 transition-all duration-280",
                    "min-h-[44px]", // WCAG 2.1 minimum touch target
                    tab === t ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                  )}
                >
                  {t === "developer" ? "For Developers" : "For Professionals"}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="grid grid-cols-1 gap-x-8 gap-y-12 lg:grid-cols-12">
          <div className="hidden lg:col-span-3 lg:block" />
          <div className="lg:col-span-9">
            <ol data-reveal data-stagger="120" className="space-y-1">
              {steps.map((s) => (
                <li key={s.n} data-stagger-child className="group grid grid-cols-[60px_1fr] items-baseline gap-6 border-t border-line py-8 transition-colors hover:bg-bg-tinted/40 lg:grid-cols-[80px_1fr_auto]">
                  <span className="eyebrow text-ink-3">{s.n}</span>
                  <h3 className="display text-[28px] leading-[1.05] lg:text-[40px]">{s.t}</h3>
                  <p className="text-[15px] leading-[1.5] text-ink-2 lg:max-w-[420px] lg:text-right">{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
