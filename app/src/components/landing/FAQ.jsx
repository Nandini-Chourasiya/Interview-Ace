import { useState } from "react";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";

// Scoped to features that exist today. Pricing questions are omitted while the
// pricing model is still being worked out.
const FAQS = [
  { q: "How is the AI Interview different from ChatGPT?", a: "InterviewAce doesn't just generate questions. It conducts structured mock interviews, asks follow-up questions based on your responses, evaluates your performance, and provides detailed feedback with actionable suggestions for improvement." },
  { q: "Are the professionals verified?", a: "Yes. Every professional profile is manually reviewed before joining the platform. Their experience, technical background, and interview expertise are verified to ensure high-quality mock interview sessions." },
  { q: "What happens during Stranger Match?", a: "You'll be matched with another developer preparing for interviews. Both participants receive the same interview problem and take turns acting as interviewer and interviewee, creating a realistic peer mock interview experience." },
  { q: "Is my interview data private?", a: "Yes. Your interview sessions, reports, resumes, recordings, and feedback remain private and are only accessible to you unless you explicitly choose to share them." },
  { q: "How does the interview report help me improve?", a: "Every completed interview generates a detailed report covering communication, technical accuracy, problem-solving approach, confidence, and areas for improvement. The report also provides practical recommendations for your next practice session." },
  { q: "Can I upload my own resume?", a: "Yes. Uploading your resume allows InterviewAce to personalise interview questions based on your skills, projects, experience, and target role." },
  { q: "Do I need to install anything?", a: "No. InterviewAce runs entirely in your browser. Simply sign in, allow camera and microphone access when required, and start practising." },
  { q: "Which roles can I prepare for?", a: "You can practise for Software Engineer, Frontend, Backend, Full Stack, Data Structures & Algorithms, System Design, Machine Learning, Product Engineering, and many other technical interview roles." },
];

export const FAQ = () => {
  const [open, setOpen] = useState(null);
  return (
    <section id="faq" className="px-6 py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-10 grid grid-cols-1 gap-8 lg:mb-14 lg:grid-cols-12">
          <div className="lg:col-span-3"><MetaTag>FAQ</MetaTag></div>
          <h2 data-reveal className="display col-span-1 text-[36px] leading-[1.02] lg:col-span-9 lg:text-[64px]">Everything you need to know</h2>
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
                  {/* rotate-45 turns the + into an ×. The colour swap is part of
                      the transition too, so the chip fills in smoothly instead
                      of snapping to ink the instant it opens.
                      The open/closed colours are mutually exclusive rather than
                      layered: `cn` is plain clsx, so shipping `text-ink-2` and
                      `text-bg` together let stylesheet order pick the winner —
                      ink-2 won, drawing a near-black × on a near-black chip. */}
                  <span className={cn("mt-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-[rotate,background-color,border-color,color] duration-280 ease-[var(--ease-out-quart)]", open === i ? "rotate-45 border-ink bg-ink text-bg" : "border-line-strong text-ink-2")}>
                    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <path d="M8 3v10M3 8h10" />
                    </svg>
                  </span>
                </button>
                {/* Height animates via 0fr→1fr on a grid row, which works with
                    content of unknown height. Scoped to grid-template-rows —
                    `transition-all` also animated padding and colour here. */}
                <div id={`faq-answer-${i}`} role="region" className="grid overflow-hidden transition-[grid-template-rows] duration-[420ms] ease-[var(--ease-out-quart)]" style={{ gridTemplateRows: open === i ? "1fr" : "0fr" }}>
                  <div className="min-h-0 overflow-hidden">
                    <p
                      className="pb-7 text-[15px] leading-[1.6] text-ink-2 lg:max-w-[640px] lg:text-[16px] transition-[opacity,transform] duration-500 ease-[var(--ease-out-quart)]"
                      style={{
                        opacity: open === i ? 1 : 0,
                        // Rises into place. Was translateY(-6px), which dropped the
                        // answer downwards against the direction the row expands.
                        transform: open === i ? "translateY(0)" : "translateY(6px)",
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
