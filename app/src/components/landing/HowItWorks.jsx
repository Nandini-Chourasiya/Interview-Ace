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
        <header className="mb-12 grid grid-cols-1 gap-4 sm:gap-8 lg:mb-16 lg:grid-cols-12">
          <div className="lg:col-span-3"><MetaTag>How it works</MetaTag></div>
          <div data-reveal className="lg:col-span-9">
            <h2 className="display text-[32px] leading-[1.02] sm:text-[36px] lg:text-[64px]">
              Two sides.<br />
              <span className="text-ink-3">One loop.</span>
            </h2>
            {/* Mobile: a full-width 2-column grid, so both options are exactly
                equal width regardless of label length. From sm up it reverts to
                inline-flex, which restores the original content-sized pill —
                grid-template-columns is simply ignored once display is flex. */}
            <div className="mt-7 grid w-full max-w-[380px] grid-cols-2 rounded-full border border-line p-1 sm:mt-8 sm:inline-flex sm:w-auto sm:max-w-none">
              {["developer", "professional"].map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  aria-pressed={tab === t}
                  className={cn(
                    // NOT .eyebrow: index.css is unlayered, so its
                    // `max-width:768px` rule (12px, wider than desktop's 11.5px)
                    // beats every Tailwind utility and cannot be tuned per
                    // breakpoint. "FOR PROFESSIONALS" needs 132px at 12px but an
                    // equal-width cell is 131px at 320px — infeasible by 1px.
                    // These utilities reproduce .eyebrow exactly at sm+ and only
                    // ease off below it, staying on the 11px floor index.css
                    // itself sets for WCAG.
                    "font-mono uppercase text-[11px] font-normal leading-none tracking-[0.04em]",
                    "sm:text-[11.5px] sm:tracking-[0.06em]",
                    "flex items-center justify-center whitespace-nowrap rounded-full px-2 transition-all duration-280 sm:px-5",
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
            {/* Mobile is a 2-column grid holding THREE children, so the
                description auto-flowed into row 2 of the 60px number column and
                rendered 60px wide (one word per line). col-span-2 gives it its
                own full-width row; lg:col-span-1 returns it to the third column
                of the untouched desktop 3-column row. The number column is
                `auto` rather than a fixed 60px so the title gets that space
                back at 320px. */}
            <ol data-reveal data-stagger="120" className="space-y-1">
              {steps.map((s) => (
                <li key={s.n} data-stagger-child className="group grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2.5 border-t border-line py-7 transition-colors hover:bg-bg-tinted/40 sm:gap-x-5 lg:grid-cols-[80px_1fr_auto] lg:gap-x-6 lg:gap-y-0 lg:py-8">
                  <span className="eyebrow text-ink-3">{s.n}</span>
                  <h3 className="display text-[24px] leading-[1.08] sm:text-[28px] lg:text-[40px]">{s.t}</h3>
                  <p className="col-span-2 text-[14.5px] leading-[1.55] text-ink-2 sm:text-[15px] lg:col-span-1 lg:max-w-[420px] lg:text-right">{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
