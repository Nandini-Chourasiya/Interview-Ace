import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { Logo } from "./Logo";
import { Button } from "./Button";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "@/lib/cn";

const NAV_LINKS = [
  { label: "Work", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "Community", href: "#community" },
  { label: "Pricing", href: "#pricing" },
];

const smoothScrollTo = (href) => (e) => {
  if (!href?.startsWith("#")) return;
  const target = document.querySelector(href);
  if (!target) return;
  e.preventDefault();
  const top = target.getBoundingClientRect().top + window.scrollY - 80;
  if (window.__lenis) window.__lenis.scrollTo(top, { duration: 1.2 });
  else window.scrollTo({ top, behavior: "smooth" });
};

export const PillNav = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoverRect, setHoverRect] = useState(null);
  const navRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const updateHover = (e) => {
    const link = e.currentTarget;
    const nav = navRef.current;
    if (!nav) return;
    const linkRect = link.getBoundingClientRect();
    const navRect = nav.getBoundingClientRect();
    setHoverRect({ left: linkRect.left - navRect.left, width: linkRect.width });
  };
  const clearHover = () => setHoverRect(null);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4 lg:px-10 lg:py-6">
          <Link to="/" className="group flex items-center">
            <Logo size="lg" className="transition-opacity group-hover:opacity-70" />
          </Link>

          <nav
            ref={navRef}
            onMouseLeave={clearHover}
            className={cn(
              "pill relative hidden items-center gap-1 border bg-bg/80 backdrop-blur-xl transition-all duration-280 lg:flex",
              scrolled ? "border-line-strong shadow-[0_8px_30px_-12px_rgba(0,0,0,0.18)]" : "border-line"
            )}
          >
            <span
              aria-hidden
              className="absolute top-1/2 -translate-y-1/2 rounded-full bg-bg-tinted transition-all duration-[380ms] ease-[var(--ease-out-quart)] pointer-events-none"
              style={{
                left: hoverRect ? hoverRect.left : 0,
                width: hoverRect ? hoverRect.width : 0,
                height: 32,
                opacity: hoverRect ? 1 : 0,
              }}
            />
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={smoothScrollTo(link.href)}
                onMouseEnter={updateHover}
                className="eyebrow relative rounded-full px-4 py-2 text-ink-3 transition-colors duration-200 hover:text-ink"
              >
                {link.label}
              </a>
            ))}
            <Link to="/login" onMouseEnter={updateHover}>
              <span className="eyebrow relative rounded-full px-4 py-2 text-ink-3 transition-colors hover:text-ink block">
                Sign in
              </span>
            </Link>
            <span
              className="ml-2 flex items-center gap-1.5 border-l border-line pl-3 pr-2 text-[10.5px] text-ink-3 cursor-help"
              title="Platform is live — private beta, India"
              aria-label="Platform status: live"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-success anim-pulse-dot" />
              <span className="font-mono uppercase tracking-[0.04em]">LIVE</span>
            </span>
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <ThemeToggle />
            <Link to="/signup">
              <Button size="md" iconRight={<Arrow />}>
                Get started
              </Button>
            </Link>
          </div>

          <button
            className="pill flex h-11 w-11 items-center justify-center border border-line text-ink lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              {mobileOpen ? (
                <>
                  <path d="M18 6L6 18" />
                  <path d="M6 6l12 12" />
                </>
              ) : (
                <>
                  <path d="M3 6h18" />
                  <path d="M3 12h18" />
                  <path d="M3 18h18" />
                </>
              )}
            </svg>
          </button>
        </div>

        {mobileOpen && (
          <div id="mobile-nav-drawer" className="anim-fade-in border-b border-line bg-bg lg:hidden" role="navigation" aria-label="Mobile navigation">
            <div className="mx-auto flex max-w-[1400px] flex-col gap-1 px-6 py-6">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={(e) => { setMobileOpen(false); smoothScrollTo(link.href)(e); }}
                  className="display py-3 text-[28px]"
                >
                  {link.label}
                </a>
              ))}
              <div className="mt-4 flex items-center gap-3">
                <Link to="/login" className="flex-1">
                  <Button variant="outline" size="md" className="w-full">Sign in</Button>
                </Link>
                <Link to="/signup" className="flex-1">
                  <Button size="md" className="w-full">Get started</Button>
                </Link>
              </div>
              <div className="mt-4 flex justify-center"><ThemeToggle /></div>
            </div>
          </div>
        )}
      </header>
      <div className="h-[88px] lg:h-[104px]" aria-hidden />
    </>
  );
};

const Arrow = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);
