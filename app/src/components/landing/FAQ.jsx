import { useState } from "react";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";

const FAQS = [
  { q: "How is the AI interviewer different from ChatGPT?", a: "It's tuned for the cadence of a real interview — clarifying questions, follow-ups when you're shallow, silence when you're rambling. It scores you against a rubric, not on niceness." },
  { q: "Are the professionals actually senior engineers?", a: "Every professional is verified — LinkedIn handle, current employer, and a paid bench test before they ever take a session. We reject around 60% of applicants." },
  { q: "What does it cost?", a: "Everything on the platform is free. The only money on the platform is between you and a professional you book — they set their own rate, and you pay them directly via Razorpay." },
  { q: "What happens during stranger matching?", a: "We pair you with someone working on similar skills, give you a shared problem, and you take turns interviewing each other. 30 minutes per side. No video unless you both opt in." },
  { q: "Is my code private?", a: "Every session is end-to-end encrypted at rest. The AI sees only what you submit. Professionals see what you share in their session — nothing more." },
  { q: "How does the report work?", a: "After every AI interview: overall score, per-question evaluation, 5-dimension breakdown, SWOT analysis, and a tailored 7-day study plan." },
  { q: "Can I bring my own resume?", a: "Yes. Upload it once during onboarding. Every interview is then tailored to the role and seniority on your resume." },
  { q: "Do you offer team or college plans?", a: "Yes — we work with 40+ universities and bootcamps. Email teams@interviewace.in for pricing." },
];

export const FAQ = () => {
  const [open, setOpen] = useState(null);
  return (
    <section className="px-6 py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-10 grid grid-cols-1 gap-8 lg:mb-14 lg:grid-cols-12">
          <div className="lg:col-span-3"><MetaTag>FAQ</MetaTag></div>
          <h2 data-reveal className="display col-span-1 text-[36px] leading-[1.02] lg:col-span-9 lg:text-[64px]">Questions, answered.</h2>
        </header>
        <div className="grid grid-cols-1 gap-x-8 lg:grid-cols-12">
          <div className="hidden lg:col-span-3 lg:block" />
          <ul data-reveal data-stagger="50" className="lg:col-span-9">
            {FAQS.map((f, i) => (
              <li key={i} data-stagger-child className="border-t border-line last:border-b">
                <button
                  onClick={() => setOpen(open === i ? null : i)}
                  aria-expanded={open === i}
                  aria-controls={`faq-answer-${i}`}
                  className="group flex w-full items-start justify-between gap-6 py-6 text-left transition-colors hover:bg-bg-tinted/40 lg:py-7"
                >
                  <h3 className="display text-[19px] leading-[1.25] text-ink lg:text-[24px]">{f.q}</h3>
                  <span className={cn("mt-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-ink-2 transition-transform duration-280", open === i && "rotate-45 border-ink bg-ink text-bg")}>
                    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <path d="M8 3v10M3 8h10" />
                    </svg>
                  </span>
                </button>
                <div id={`faq-answer-${i}`} role="region" className="grid overflow-hidden transition-all duration-[420ms] ease-[var(--ease-out-quart)]" style={{ gridTemplateRows: open === i ? "1fr" : "0fr" }}>
                  <div className="min-h-0 overflow-hidden">
                    <p
                      className="pb-7 text-[15px] leading-[1.6] text-ink-2 lg:max-w-[640px] lg:text-[16px] transition-all duration-500 ease-[var(--ease-out-quart)]"
                      style={{
                        opacity: open === i ? 1 : 0,
                        transform: open === i ? "translateY(0)" : "translateY(-6px)",
                        transitionDelay: open === i ? "120ms" : "0ms",
                      }}
                    >{f.a}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
