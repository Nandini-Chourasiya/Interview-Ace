import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MetaTag } from "@/components/ui/MetaTag";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { setRole as persistRole } from "@/hooks/useRole";
import { useAuth, needsOnboarding } from "@/lib/auth";
import { ApiError } from "@/lib/api";

const ROLES = [
  {
    id: "developer",
    eyebrow: "FOR DEVELOPERS",
    title: "I'm learning & practicing.",
    desc: "Drill with AI, book real pros, match with strangers. Track every score.",
    bullets: ["3 free AI interviews / month", "Browse verified pros", "Stranger matching in ~30s"],
    color: "var(--color-brand-lime)",
    ink: "#0a0a0a",
    to: "/onboarding/developer",
  },
  {
    id: "professional",
    eyebrow: "FOR PROFESSIONALS",
    title: "I'm an expert & mentor.",
    desc: "Take paid mock interviews on your schedule. Build reputation. Get paid via Razorpay.",
    bullets: ["Set your own rate & hours", "Filtered request queue", "Direct Razorpay payouts"],
    color: "var(--color-brand-navy)",
    ink: "#fafaf7",
    to: "/onboarding/professional",
  },
];

export const Signup = () => {
  const nav = useNavigate();
  const { loginGoogle } = useAuth();
  const [selected, setSelected] = useState(null);
  const [serverError, setServerError] = useState(null);

  // Cap the fixed-width Google button to its container so it never overflows a
  // narrow phone; desktop keeps 360 (the container is wider) → unchanged.
  const googleWrapRef = useRef(null);
  const [googleBtnWidth, setGoogleBtnWidth] = useState(360);
  useEffect(() => {
    const measure = () => {
      const w = googleWrapRef.current?.clientWidth;
      if (w) setGoogleBtnWidth(Math.max(200, Math.min(360, Math.floor(w))));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [selected]);

  // Continue / Sign up with Google. A role must be chosen first — the backend
  // needs one to create a first-time Google account. Existing Google accounts
  // are simply signed in and routed by their real role.
  const handleGoogle = async (credential) => {
    if (!selected) { setServerError("Pick how you'll use InterviewAce first."); return; }
    setServerError(null);
    try {
      const user = await loginGoogle(credential, selected.toUpperCase());
      persistRole(user.role.toLowerCase());
      if (needsOnboarding(user)) {
        nav(user.role === "PROFESSIONAL" ? "/onboarding/professional" : "/onboarding/developer", { replace: true });
        return;
      }
      nav(user.role === "PROFESSIONAL" ? "/dashboard/professional" : "/dashboard/developer", { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Google sign-up failed");
    }
  };

  return (
    <main className="min-h-screen bg-bg text-ink">
      <header className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/"><Logo size="lg" /></Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/login" className="eyebrow text-ink-3 hover:text-ink transition-colors">Sign in →</Link>
        </div>
      </header>

      <section className="px-6 py-12 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-[1100px]">
          <div className="mb-10 lg:mb-14">
            <MetaTag>Sign up · Step 1 of 2</MetaTag>
            <h1 className="display-xl mt-5 text-[44px] leading-[0.98] lg:text-[80px]">
              How will you use<br />
              <span className="text-ink-3">InterviewAce?</span>
            </h1>
            <p className="mt-5 max-w-[520px] text-[16px] leading-[1.55] text-ink-2">
              Pick your side of the loop. You can always create the other later, but onboarding is tailored.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {ROLES.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelected(r.id)}
                className={cn(
                  "group relative flex flex-col gap-8 overflow-hidden rounded-3xl p-8 text-left transition-all duration-280 lg:p-10",
                  selected === r.id ? "scale-[1.01] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.25)]" : "hover:scale-[1.005]"
                )}
                style={{ background: r.color, color: r.ink, outline: selected === r.id ? `2px solid ${r.ink}` : "none", outlineOffset: -8 }}
              >
                <div className="absolute inset-0 bg-grid opacity-[0.15]" />
                <div className="relative flex items-center justify-between">
                  <MetaTag className="!text-current opacity-70">{r.eyebrow}</MetaTag>
                  <div className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full border transition-all",
                    selected === r.id ? "border-current bg-current" : "border-current/50"
                  )}>
                    {selected === r.id && (
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={r.color} strokeWidth="3.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>
                    )}
                  </div>
                </div>

                <div className="relative">
                  <h2 className="display-xl text-[36px] leading-[1] lg:text-[44px]">{r.title}</h2>
                  <p className="mt-4 text-[14.5px] leading-[1.55] opacity-75">{r.desc}</p>
                </div>

                <ul className="relative space-y-2.5">
                  {r.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-[13.5px] opacity-85">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5"/></svg>
                      {b}
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>

          {/* Continue with Google — enabled once a role is chosen */}
          <div className="mx-auto mt-10 max-w-[440px]">
            <div className="mb-5 flex items-center gap-4">
              <div className="h-px flex-1 bg-line" />
              <span className="eyebrow text-ink-3">or sign up with Google</span>
              <div className="h-px flex-1 bg-line" />
            </div>
            <div className="flex flex-col items-center gap-2">
              {selected && import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
                <div ref={googleWrapRef} className="w-full flex justify-center">
                  <GoogleLogin
                    onSuccess={(resp) => handleGoogle(resp.credential)}
                    onError={() => setServerError("Google sign-up failed. Please try email or check that this domain is authorized.")}
                    theme="outline"
                    shape="pill"
                    text="continue_with"
                    width={googleBtnWidth}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  title={selected ? "Google sign-up requires VITE_GOOGLE_CLIENT_ID to be configured" : "Choose how you'll use InterviewAce first"}
                  aria-disabled="true"
                  className="pill flex w-full max-w-[360px] items-center justify-center gap-3 border border-line bg-bg-elevated py-3 text-[13.5px] font-medium text-ink-3 opacity-50 cursor-not-allowed"
                >
                  <GoogleIcon />
                  Continue with Google
                </button>
              )}
              {!selected && <p className="eyebrow text-ink-4">Pick a role above to continue with Google.</p>}
              {serverError && (
                <div role="alert" className="mt-1 w-full max-w-[360px] rounded-xl border border-danger/40 bg-danger/8 px-4 py-2.5 text-center text-[12.5px] text-danger">
                  {serverError}
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 flex items-center justify-between">
            <Link to="/" className="eyebrow text-ink-3 hover:text-ink transition-colors">← Back</Link>
            <Button
              size="lg"
              disabled={!selected}
              onClick={() => { if (!selected) return; persistRole(selected); nav(ROLES.find((r) => r.id === selected).to); }}
              iconRight={<Arrow />}
            >
              Continue
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
};

const Arrow = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);

const GoogleIcon = () => (
  <svg width="16" height="16" viewBox="0 0 48 48">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.5-5.2l-6.2-5.3c-2 1.5-4.6 2.5-7.3 2.5-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.6 39.6 16.3 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4 5.7l6.2 5.3c-.4.4 6.5-4.8 6.5-15 0-1.3-.1-2.4-.4-3.5z"/>
  </svg>
);
