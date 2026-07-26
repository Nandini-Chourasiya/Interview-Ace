import { useEffect, useRef, useState } from "react";

const TEAM = [
  { name: "Kunal Sonare", handle: "linkedin.com/in/kunal-sonare", url: "https://www.linkedin.com/in/kunal-sonare/" },
  { name: "Nandini Chourasiya", handle: "linkedin.com/in/nandinichourasiya", url: "https://www.linkedin.com/in/nandinichourasiya/" },
];

/**
 * Footer attribution popover.
 *
 * Opens upward (`bottom-full`) because the trigger sits on the last line of the
 * page — a downward panel would render past the document edge.
 *
 * Close/focus behaviour follows the AppShell dropdowns: mousedown outside and
 * Escape both dismiss. Focus moves to the first row on open and returns to the
 * trigger on close, so keyboard users aren't dropped at the top of the document.
 */
export const GitTogether = () => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const firstRowRef = useRef(null);
  // Only pull focus back when the popover itself closes — not on first mount,
  // which would otherwise yank focus to the footer on page load.
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open) {
      if (wasOpen.current) triggerRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    firstRowRef.current?.focus();

    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    // `mousedown` mirrors the AppShell dropdowns; `touchstart` makes tap-outside
    // dismiss on mobile without waiting for a synthesised click.
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="git-together-popover"
        className="eyebrow text-ink underline-offset-4 hover:underline transition-colors"
      >
        Git Together
      </button>

      {open && (
        <div
          id="git-together-popover"
          role="dialog"
          aria-label="Git Together"
          // normal-case / tracking-normal / font-[family-name:var(--font-display)]
          // undo what the panel inherits from the surrounding `.eyebrow`
          // paragraph, which is mono, uppercase and widely tracked — names would
          // otherwise render as "KUNAL SONARE".
          className="anim-popover-in absolute bottom-full left-0 z-30 mb-3 w-[min(280px,calc(100vw-48px))] overflow-hidden rounded-2xl border border-line bg-bg-elevated shadow-[0_30px_60px_-20px_rgba(0,0,0,0.25)] normal-case tracking-normal font-[family-name:var(--font-display)]"
        >
          <div className="border-b border-line px-4 py-3">
            <p className="text-[13.5px] font-medium text-ink">Git Together</p>
            <p className="mt-0.5 text-[12.5px] text-ink-3">Building InterviewAce together.</p>
          </div>
          <ul>
            {TEAM.map((m, i) => (
              <li key={m.url}>
                {/* The whole row is the link — a bigger tap target than a
                    trailing "View LinkedIn →", and the obvious hit area on touch. */}
                <a
                  ref={i === 0 ? firstRowRef : undefined}
                  href={m.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-3 transition-colors hover:bg-bg-tinted focus-visible:bg-bg-tinted"
                >
                  <PersonIcon />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] text-ink">{m.name}</span>
                    <span className="block truncate text-[11.5px] text-ink-3">{m.handle}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </span>
  );
};

// Monochrome to match the footer's other icons (e.g. the language globe) —
// a colour emoji would be the only saturated mark in the footer.
const PersonIcon = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-ink-3"
    aria-hidden="true"
  >
    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);
