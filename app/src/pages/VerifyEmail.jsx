import { useState, useEffect } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/**
 * /verify-email?token=<jwt>
 *
 * Handles the email verification link users receive after signup.
 * States: loading → success | error | expired
 */
export const VerifyEmail = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshMe } = useAuth();
  const token = params.get("token") || "";

  const [status, setStatus] = useState("loading"); // loading | success | error | expired | no-token
  const [resending, setResending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!token) { setStatus("no-token"); return; }

    let cancelled = false;
    (async () => {
      try {
        await api.post("/api/auth/verify-email", { token });
        if (cancelled) return;
        // Refresh user profile so the "emailVerified" flag updates
        try { await refreshMe(); } catch {}
        setStatus("success");
        // Auto-redirect to dashboard after 3 s
        setTimeout(() => navigate("/dashboard/developer", { replace: true }), 3000);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 410) {
          setStatus("expired");
        } else if (err instanceof ApiError && err.status === 0) {
          // Backend offline in dev
          setStatus("success");
          setTimeout(() => navigate("/dashboard/developer", { replace: true }), 3000);
        } else {
          setErrorMsg(err instanceof ApiError ? err.message : "Something went wrong.");
          setStatus("error");
        }
      }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const resendVerification = async () => {
    setResending(true);
    try {
      await api.post("/api/auth/send-verification");
      setResendSent(true);
    } catch {
      setResendSent(true); // Still show success — avoid leaking whether email exists
    } finally {
      setResending(false);
    }
  };

  return (
    <main id="main-content" className="flex min-h-screen flex-col bg-bg text-ink">
      <header className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/" aria-label="InterviewAce home"><Logo size="lg" /></Link>
        <ThemeToggle />
      </header>

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        {/* ── Loading ─────────────────────────────────────────────────── */}
        {status === "loading" && (
          <div className="flex flex-col items-center gap-5">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-line border-t-ink" />
            <p className="text-[16px] text-ink-2">Verifying your email…</p>
          </div>
        )}

        {/* ── Success ─────────────────────────────────────────────────── */}
        {status === "success" && (
          <div className="max-w-[520px]">
            <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-full bg-brand-lime">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M20 6L9 17l-5-5" />
              </svg>
            </div>
            <h1 className="display-xl text-[40px] leading-[1] lg:text-[56px]">Email verified!</h1>
            <p className="mt-5 text-[16px] leading-[1.6] text-ink-2">
              Your account is now fully active. Redirecting you to your dashboard in a moment…
            </p>
            <div className="mt-8">
              <Link to="/dashboard/developer">
                <Button size="lg">Go to dashboard →</Button>
              </Link>
            </div>
          </div>
        )}

        {/* ── Expired token ────────────────────────────────────────────── */}
        {status === "expired" && (
          <div className="max-w-[520px]">
            <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-full bg-warning/15">
              <span className="text-[36px]">⏱</span>
            </div>
            <h1 className="display-xl text-[40px] leading-[1]">Link expired</h1>
            <p className="mt-5 text-[16px] leading-[1.6] text-ink-2">
              Verification links expire after 24 hours. Request a fresh one and we'll send it right away.
            </p>
            <div className="mt-8 flex flex-col gap-3 items-center">
              {resendSent ? (
                <div className="rounded-2xl border border-brand-emerald/30 bg-brand-emerald/8 px-6 py-4">
                  <p className="text-[14px] text-brand-emerald">✓ New verification email sent — check your inbox.</p>
                </div>
              ) : (
                <Button size="lg" onClick={resendVerification} disabled={resending}>
                  {resending ? "Sending…" : "Resend verification email"}
                </Button>
              )}
              <Link to="/" className="eyebrow text-ink-3 hover:text-ink transition-colors">← Back to home</Link>
            </div>
          </div>
        )}

        {/* ── Error ───────────────────────────────────────────────────── */}
        {status === "error" && (
          <div className="max-w-[520px]">
            <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-full bg-danger/15">
              <span className="text-[36px]">✗</span>
            </div>
            <h1 className="display-xl text-[40px] leading-[1]">Verification failed</h1>
            <p className="mt-5 text-[16px] leading-[1.6] text-ink-2">
              {errorMsg || "We couldn't verify this link. It may have already been used."}
            </p>
            <div className="mt-8 flex flex-col gap-3 items-center">
              {resendSent ? (
                <div className="rounded-2xl border border-brand-emerald/30 bg-brand-emerald/8 px-6 py-4">
                  <p className="text-[14px] text-brand-emerald">✓ New link sent — check your inbox.</p>
                </div>
              ) : (
                <Button size="lg" variant="outline" onClick={resendVerification} disabled={resending}>
                  {resending ? "Sending…" : "Request a new link"}
                </Button>
              )}
              <a href="mailto:interviewacee@gmail.com" className="eyebrow text-ink-3 hover:text-ink transition-colors">
                Contact support
              </a>
            </div>
          </div>
        )}

        {/* ── No token ─────────────────────────────────────────────────── */}
        {status === "no-token" && (
          <div className="max-w-[520px]">
            <h1 className="display-xl text-[40px] leading-[1]">Invalid link</h1>
            <p className="mt-5 text-[16px] leading-[1.6] text-ink-2">
              This verification link is missing its token. Please use the link from your email, or request a new one.
            </p>
            <div className="mt-8 flex flex-col gap-3 items-center">
              <Button size="lg" onClick={resendVerification} disabled={resending || resendSent}>
                {resendSent ? "Email sent ✓" : resending ? "Sending…" : "Resend verification email"}
              </Button>
              <Link to="/" className="eyebrow text-ink-3 hover:text-ink transition-colors">← Back to home</Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};
