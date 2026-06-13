import { useState } from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";

export const Wizard = ({ steps, initialData = {}, onComplete, role }) => {
  const [idx, setIdx] = useState(0);
  const [data, setData] = useState(initialData);
  const [direction, setDirection] = useState(1);
  const [errors, setErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const current = steps[idx];
  const isLast = idx === steps.length - 1;
  const progress = ((idx + 1) / steps.length) * 100;

  const update = (patch) => {
    setData((d) => ({ ...d, ...patch }));
    // Clear errors on any field update
    setErrors([]);
  };

  const next = async () => {
    if (submitting) return;
    if (current.validate) {
      const errs = current.validate(data);
      if (errs && errs.length > 0) {
        setErrors(errs);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }
    setErrors([]);
    setDirection(1);
    if (isLast) {
      setSubmitting(true);
      try {
        await onComplete?.(data);
      } catch (e) {
        const msg = e?.message || "Could not complete onboarding";
        setErrors([msg]);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } finally {
        setSubmitting(false);
      }
    } else {
      setIdx((i) => i + 1);
    }
  };

  const back = () => {
    setErrors([]);
    setDirection(-1);
    setIdx((i) => Math.max(0, i - 1));
  };

  const StepComponent = current.component;

  return (
    <main className="min-h-screen bg-bg text-ink">
      {/* Top bar */}
      <header className="sticky top-0 z-10 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-6 py-4 lg:px-10">
          <Link to="/" className="flex items-center"><Logo size="md" /></Link>
          <div className="hidden items-center gap-6 lg:flex">
            <MetaTag>{role} onboarding · Step {String(idx + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}</MetaTag>
            <div className="flex gap-1">
              {steps.map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-280",
                    i < idx ? "bg-ink w-6" : i === idx ? "bg-ink w-12 animate-pulse" : "bg-line w-6"
                  )}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </div>
        <div className="h-0.5 bg-line">
          <div className="h-full bg-ink transition-all duration-500 ease-[var(--ease-out-quart)]" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <section className="px-6 py-12 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-[760px]">
          <div className="mb-10 lg:mb-14">
            <MetaTag>{current.eyebrow || `Step ${idx + 1}`}</MetaTag>
            <h1 className="display-xl mt-4 text-[38px] leading-[1.02] lg:text-[56px]">{current.title}</h1>
            {current.subtitle && <p className="mt-4 max-w-[560px] text-[16px] leading-[1.55] text-ink-2">{current.subtitle}</p>}
          </div>

          {/* Validation errors banner */}
          {errors.length > 0 && (
            <div className="mb-6 rounded-2xl border border-danger px-5 py-4" style={{ backgroundColor: "rgba(232,90,79,0.07)" }}>
              <p className="eyebrow mb-2 text-danger">Please fix the following before continuing</p>
              <ul className="flex flex-col gap-1">
                {errors.map((err, i) => (
                  <li key={i} className="flex items-start gap-2 text-[13px] text-danger">
                    <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-danger text-[9px]">!</span>
                    {err}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div key={idx} className="anim-fade-up" style={{ animationDuration: "350ms" }}>
            <StepComponent data={data} update={update} errors={errors} />
          </div>

          <div className="mt-12 flex items-center justify-between border-t border-line pt-8">
            <Button variant="outline" size="md" onClick={back} disabled={idx === 0}>← Back</Button>
            <span className="eyebrow text-ink-3 lg:hidden">{idx + 1} / {steps.length}</span>
            <Button size="md" onClick={next} disabled={submitting} iconRight={<Arrow />}>
              {submitting ? "Creating your account…" : isLast ? "Complete onboarding" : "Continue"}
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
};

const Arrow = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);
