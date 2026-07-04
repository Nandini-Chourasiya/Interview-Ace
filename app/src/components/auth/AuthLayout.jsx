import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MetaTag } from "@/components/ui/MetaTag";
import { api } from "@/lib/api";

export const AuthLayout = ({
  children,
  eyebrow,
  headline,
  subline,
  brandColor = "var(--color-brand-lime)",
  brandInk = "#0a0a0a",
}) => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.get("/api/public/stats")
      .then((s) => { if (!cancelled && s) setStats(s); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <main id="main-content" className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      {/* Left — brand panel */}
      <aside
        className="relative hidden flex-col justify-between p-10 lg:col-span-5 lg:flex"
        style={{ background: brandColor, color: brandInk }}
        aria-label="InterviewAce brand panel"
      >
        <div className="absolute inset-0 bg-grid opacity-25" aria-hidden="true" />

        <div className="relative flex items-center justify-between">
          <Link to="/" aria-label="InterviewAce home">
            <Logo size="lg" />
          </Link>
          <MetaTag className="!text-current opacity-60">v0.1 · Private beta</MetaTag>
        </div>

        <div className="relative">
          <MetaTag className="!text-current opacity-60">{eyebrow}</MetaTag>
          <h1 className="display-xl mt-5 text-[52px] leading-[0.98]">{headline}</h1>
          {subline && (
            <p className="mt-5 max-w-[440px] text-[15.5px] leading-[1.55] opacity-75">
              {subline}
            </p>
          )}
        </div>

        {/* Live platform stats — hidden until real numbers arrive */}
        {stats && (
          <div
            className="relative grid grid-cols-3 gap-3 border-t border-current/15 pt-6 opacity-80"
            aria-label="Platform statistics"
          >
            <Stat label="Developers" value={stats.developers ?? 0} />
            <Stat label="Verified pros" value={stats.professionals ?? 0} />
            <Stat label="Sessions run" value={stats.sessionsCompleted ?? 0} />
          </div>
        )}
      </aside>

      {/* Right — form */}
      <section className="relative flex flex-col px-6 py-6 lg:col-span-7 lg:px-12 lg:py-8">
        <header className="mb-12 flex items-center justify-between lg:mb-16">
          <Link to="/" className="lg:hidden" aria-label="Go to home">
            <Logo size="md" />
          </Link>
          <span className="hidden lg:block" />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/" className="eyebrow text-ink-3 hover:text-ink transition-colors">
              ← Back
            </Link>
          </div>
        </header>

        {/* aria-live region so screen readers announce validation errors */}
        <div aria-live="polite" aria-atomic="true" className="sr-only" id="auth-announcer" />

        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center">
          {children}
        </div>

        <footer className="mx-auto mt-10 flex w-full max-w-[440px] items-center justify-between text-ink-3">
          <p className="eyebrow">© 2026 InterviewAce</p>
          <div className="flex gap-4">
            <a href="/privacy" className="eyebrow hover:text-ink transition-colors">
              Privacy
            </a>
            <a href="/terms" className="eyebrow hover:text-ink transition-colors">
              Terms
            </a>
          </div>
        </footer>
      </section>
    </main>
  );
};

const Stat = ({ label, value }) => (
  <div>
    <p className="display text-[24px]">{value}</p>
    <p className="eyebrow mt-1 opacity-70">{label}</p>
  </div>
);
