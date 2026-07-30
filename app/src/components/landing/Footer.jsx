import { Link } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { GitTogether } from "@/components/landing/GitTogether";

// Every entry resolves to something real: an existing route, a landing-section
// anchor, or a mailbox. Nothing here is a stub — Careers, Press, Blog ("soon"),
// and System status were removed rather than left pointing at pages that don't
// exist, since a dead link costs more trust than a missing one.
const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "AI Interview", to: "/interview/ai" },
      { label: "Professionals", to: "/professionals" },
      { label: "Stranger match", to: "/interview/stranger" },
      { label: "Community", to: "/community" },
      { label: "Leaderboard", to: "/leaderboard" },
    ],
  },
  {
    title: "Company",
    links: [
      // "About" (which pointed at #how) was dropped: it and "Our mission" were
      // two entries for the same intent, and #how is already reachable from the
      // top nav. One destination, no duplicate messaging.
      { label: "Our mission", href: "/#mission" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help center", href: "mailto:interviewacee@gmail.com" },
      { label: "Interview guides", to: "/community" },
      { label: "Contact", href: "mailto:interviewacee@gmail.com" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", to: "/privacy" },
      { label: "Terms", to: "/terms" },
      { label: "Cookie policy", to: "/cookies" },
    ],
  },
];

// Social icons removed until the official accounts exist — the links pointed at
// unclaimed handles (linkedin.com/company/interviewace and friends), so they
// 404'd and implied a presence that isn't there yet.

// Shared link class — min-h-[44px] + flex items-center ensures WCAG 2.1 SC 2.5.5 touch target
const LINK_CLS = "text-[14px] text-ink hover:text-ink-2 transition-colors flex items-center min-h-[44px] -my-1";

export const Footer = () => {
  return (
    <footer className="border-t border-line px-6 pb-10 pt-20 lg:px-10 lg:pt-28">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-16 grid grid-cols-2 gap-10 lg:mb-24 lg:grid-cols-12 lg:gap-12">

          {/* Brand column */}
          <div className="col-span-2 lg:col-span-4">
            <Logo size="xl" />
            <p className="mt-6 max-w-[280px] text-[14px] leading-[1.55] text-ink-2">
              Build confidence before your next interview through AI practice, expert guidance, and real peer interviews.
            </p>
          </div>

          {/* Link columns */}
          {COLUMNS.map((col) => (
            <div key={col.title} className="lg:col-span-2">
              <p className="eyebrow text-ink-3 mb-3">{col.title}</p>
              <ul className="space-y-0">
                {/* The "coming soon" branch went with the Blog entry — it was
                    the only item that used it. */}
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.to ? (
                      <Link to={l.to} className={LINK_CLS}>
                        {l.label}
                      </Link>
                    ) : (
                      <a
                        href={l.href}
                        target={l.href?.startsWith("http") ? "_blank" : undefined}
                        rel={l.href?.startsWith("http") ? "noopener noreferrer" : undefined}
                        className={LINK_CLS}
                      >
                        {l.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Wordmark */}
        <div className="mb-12" aria-hidden="true">
          <p className="display text-[12vw] leading-[0.9] text-ink lg:text-[180px]">
            INTERVIEWACE
          </p>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col items-start justify-between gap-6 border-t border-line pt-8 lg:flex-row lg:items-center">
          <p className="eyebrow text-ink-3">© 2026 InterviewAce · Built by <GitTogether /></p>
          <div className="flex items-center gap-3">
            {/* Language selector — min 44px height */}
            <button
              className="pill flex h-11 items-center gap-2 border border-line px-3 text-ink-2 hover:border-ink-3 transition-colors"
              aria-label="Change language (currently English)"
              aria-haspopup="listbox"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M2 12h20M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20" />
              </svg>
              <span className="eyebrow">English (IN)</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </footer>
  );
};
