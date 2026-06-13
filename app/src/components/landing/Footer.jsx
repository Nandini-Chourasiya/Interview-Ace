import { Link } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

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
      { label: "About", href: "/#how" },
      { label: "Careers", href: "mailto:careers@interviewace.in" },
      { label: "Press", href: "mailto:press@interviewace.in" },
      { label: "Blog", href: null, comingSoon: true },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help center", href: "mailto:hello@interviewace.in" },
      { label: "Community", to: "/community" },
      { label: "Interview guides", to: "/community" },
      // Status: handled gracefully — link to email if page not live
      { label: "System status", href: "mailto:hello@interviewace.in?subject=Status inquiry", isStatus: true },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", to: "/privacy" },
      { label: "Terms", to: "/terms" },
      { label: "Cookie policy", to: "/cookies" },
      { label: "Disclosures", to: "/disclosures" },
    ],
  },
];

const SOCIALS = [
  {
    label: "LinkedIn",
    // Account pending creation — will be updated at launch
    href: "https://linkedin.com/company/interviewace",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-2-2 2 2 0 00-2 2v7h-4v-7a6 6 0 016-6zM2 9h4v12H2zM4 6a2 2 0 100-4 2 2 0 000 4z"/>
      </svg>
    ),
  },
  {
    label: "X / Twitter",
    href: "https://twitter.com/interviewace",
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
      </svg>
    ),
  },
  {
    label: "GitHub",
    href: "https://github.com/interviewace",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
      </svg>
    ),
  },
  {
    label: "Instagram",
    href: "https://instagram.com/interviewace",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
        <circle cx="12" cy="12" r="4"/>
        <circle cx="17.5" cy="6.5" r="0.1" fill="currentColor" strokeWidth="2.5"/>
      </svg>
    ),
  },
];

// Shared link class — min-h-[44px] + flex items-center ensures WCAG 2.1 SC 2.5.5 touch target
const LINK_CLS = "text-[14px] text-ink hover:text-ink-2 transition-colors flex items-center min-h-[44px] -my-1";
const LINK_OUTLINE_CLS = "text-[14px] text-ink-4 cursor-default flex items-center min-h-[44px] -my-1";

export const Footer = () => {
  return (
    <footer className="border-t border-line px-6 pb-10 pt-20 lg:px-10 lg:pt-28">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-16 grid grid-cols-2 gap-10 lg:mb-24 lg:grid-cols-12 lg:gap-12">

          {/* Brand column */}
          <div className="col-span-2 lg:col-span-4">
            <Logo size="xl" />
            <p className="mt-6 max-w-[280px] text-[14px] leading-[1.55] text-ink-2">
              The practice loop developers don&rsquo;t get anywhere else.
            </p>

            {/* Social icons — min 44×44px touch targets */}
            <div className="mt-8 flex gap-1.5" role="list" aria-label="Social media links">
              {SOCIALS.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="listitem"
                  /* h-11 w-11 = 44px × 44px — WCAG 2.1 compliant */
                  className="pill flex h-11 w-11 items-center justify-center border border-line text-ink-3 hover:border-ink hover:text-ink transition-colors"
                  aria-label={`InterviewAce on ${s.label}`}
                  title={`InterviewAce on ${s.label}`}
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Link columns */}
          {COLUMNS.map((col) => (
            <div key={col.title} className="lg:col-span-2">
              <p className="eyebrow text-ink-3 mb-3">{col.title}</p>
              <ul className="space-y-0">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.comingSoon ? (
                      <span
                        className={`${LINK_OUTLINE_CLS} gap-1.5`}
                        aria-label={`${l.label} — coming soon`}
                        title="Coming soon"
                      >
                        {l.label}
                        <span className="eyebrow text-[9px] text-ink-4 opacity-70">SOON</span>
                      </span>
                    ) : l.to ? (
                      <Link to={l.to} className={LINK_CLS}>
                        {l.label}
                      </Link>
                    ) : (
                      <a
                        href={l.href || "#"}
                        target={l.href?.startsWith("http") ? "_blank" : undefined}
                        rel={l.href?.startsWith("http") ? "noopener noreferrer" : undefined}
                        className={LINK_CLS}
                        title={l.isStatus ? "Email us for system status" : undefined}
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
          <p className="eyebrow text-ink-3">© 2026 InterviewAce · Bengaluru, India</p>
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
