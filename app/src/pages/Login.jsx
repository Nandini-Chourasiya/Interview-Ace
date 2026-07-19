import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { setRole as persistRole } from "@/hooks/useRole";
import { useAuth, needsOnboarding } from "@/lib/auth";
import { ApiError } from "@/lib/api";

const validate = ({ email, password }) => {
  const e = {};
  if (!email) e.email = "Email is required";
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) e.email = "Enter a valid email";
  if (!password) e.password = "Password is required";
  else if (password.length < 6) e.password = "Min 6 characters";
  return e;
};

export const Login = () => {
  const nav = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || null;
  const { login, verifyLoginOtp, loginGoogle } = useAuth();
  const [role, setRole] = useState("developer");
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [loading, setLoading] = useState(false);
  // OTP step: after a correct password, the backend emails a 6-digit code and
  // returns { otpRequired, challengeId, email } — collect the code here.
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpCode, setOtpCode] = useState("");
  const [resent, setResent] = useState(false);

  // The Google button has a fixed pixel width; measure its container and cap at
  // 360 so it never overflows a narrow phone. Desktop keeps 360 (the container
  // is wider), so the desktop button is unchanged.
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
  }, []);

  const update = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
    if (serverError) setServerError(null);
  };

  const finishLogin = (user) => {
    persistRole(user.role.toLowerCase());
    const home = user.role === "ADMIN" ? "/admin"
      : user.role === "PROFESSIONAL" ? "/dashboard/professional" : "/dashboard/developer";
    nav(user.role === "ADMIN" ? home : (from || home), { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) return setErrors(errs);
    setLoading(true);
    setServerError(null);
    try {
      const res = await login(form.email, form.password);
      if (res?.otpRequired) {
        // Password OK — now the emailed 6-digit code.
        setOtpChallenge(res);
        setOtpCode("");
        setResent(false);
        return;
      }
      finishLogin(res);
    } catch (err) {
      const msg = err instanceof ApiError
        ? (err.status === 429 ? "Too many attempts — wait a minute and try again." : err.message)
        : "Something went wrong";
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  const submitOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) { setServerError("Enter the 6-digit code from your email."); return; }
    setLoading(true);
    setServerError(null);
    try {
      const user = await verifyLoginOtp(otpChallenge.challengeId, otpCode.trim());
      finishLogin(user);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    setLoading(true);
    setServerError(null);
    try {
      const res = await login(form.email, form.password);
      if (res?.otpRequired) { setOtpChallenge(res); setOtpCode(""); setResent(true); }
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Couldn't resend the code — try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async (credential) => {
    setLoading(true);
    setServerError(null);
    try {
      const user = await loginGoogle(credential, role.toUpperCase());
      persistRole(user.role.toLowerCase());
      if (needsOnboarding(user)) {
        nav(user.role === "PROFESSIONAL" ? "/onboarding/professional" : "/onboarding/developer", { replace: true });
        return;
      }
      nav(from || (user.role === "PROFESSIONAL" ? "/dashboard/professional" : "/dashboard/developer"), { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Google sign-in failed";
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Sign in"
      headline={<>Welcome back.<br /><span className="opacity-55">Keep the streak going.</span></>}
      subline="Drop in for one mock, leave with a report. The loop you don't get anywhere else."
      brandColor="var(--color-brand-lime)"
    >
      {otpChallenge ? (
        <>
          <div className="mb-8">
            <h2 className="display text-[32px] leading-[1.05]">Check your email</h2>
            <p className="mt-2 text-[14px] text-ink-3">
              We sent a 6-digit sign-in code to <span className="text-ink font-medium">{otpChallenge.email}</span>.
              It expires in 10 minutes.
            </p>
          </div>
          <form onSubmit={submitOtp} className="flex flex-col gap-4" noValidate aria-label="Sign-in code form">
            <Input
              label="6-digit code"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              autoFocus
              value={otpCode}
              onChange={(e) => { setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6)); if (serverError) setServerError(null); }}
            />
            {resent && (
              <p className="text-[13px] text-brand-emerald">✓ New code sent — check your inbox (and spam folder).</p>
            )}
            {serverError && (
              <div role="alert" aria-live="assertive" className="rounded-xl border border-danger/40 bg-danger/8 px-4 py-3 text-[13px] text-danger">
                {serverError}
              </div>
            )}
            <Button type="submit" size="lg" disabled={loading || otpCode.length !== 6} className="mt-2 w-full">
              {loading ? "Verifying…" : "Verify & sign in"}
            </Button>
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => { setOtpChallenge(null); setOtpCode(""); setServerError(null); }} className="eyebrow text-ink-3 hover:text-ink">
                ← Back
              </button>
              <button type="button" onClick={resendOtp} disabled={loading} className="eyebrow text-ink-3 hover:text-ink disabled:opacity-40">
                Resend code
              </button>
            </div>
          </form>
        </>
      ) : (
      <>
      <div className="mb-8">
        <h2 className="display text-[32px] leading-[1.05]">Sign in to InterviewAce</h2>
        <p className="mt-2 text-[14px] text-ink-3">Use your account email or continue with Google.</p>
      </div>

      <div className="mb-6">
        <p className="eyebrow text-ink-3 mb-2">Sign in as</p>
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-bg-elevated p-1">
          {[
            { id: "developer", label: "Developer", sub: "Practice & book pros" },
            { id: "professional", label: "Professional", sub: "Take requests & earn" },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRole(r.id)}
              className={cn(
                "rounded-xl px-4 py-3 text-left transition-all",
                role === r.id ? "bg-ink text-bg" : "text-ink hover:bg-bg-tinted/60"
              )}
            >
              <p className="text-[13.5px] font-medium leading-none">{r.label}</p>
              <p className={cn("mt-1 text-[11px]", role === r.id ? "text-bg/70" : "text-ink-3")}>{r.sub}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="w-full flex flex-col items-center gap-2">
        {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
          <div ref={googleWrapRef} className="w-full">
            <GoogleLogin
              onSuccess={(resp) => handleGoogle(resp.credential)}
              onError={() => setServerError("Google sign-in failed. Please try email/password or check that this domain is authorized.")}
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
            title="Google sign-in requires VITE_GOOGLE_CLIENT_ID to be configured"
            aria-disabled="true"
            className="pill flex w-full items-center justify-center gap-3 border border-line bg-bg-elevated py-3 text-[13.5px] font-medium text-ink-3 opacity-50 cursor-not-allowed"
          >
            <GoogleIcon />
            Continue with Google
          </button>
        )}
      </div>

      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-line" />
        <span className="eyebrow text-ink-3">or with email</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate aria-label="Sign in form">
        <Input
          label="Email"
          name="email"
          type="email"
          placeholder="arjun@example.com"
          autoComplete="email"
          required
          value={form.email}
          onChange={update("email")}
          error={errors.email}
          icon={<MailIcon />}
        />
        <Input
          label="Password"
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={update("password")}
          error={errors.password}
        />
        <div className="-mt-1 flex justify-end">
          <Link to="/forgot-password" className="eyebrow text-ink-3 hover:text-ink">Forgot password?</Link>
        </div>
        {serverError && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-danger/40 bg-danger/8 px-4 py-3 text-[13px] text-danger"
          >
            {serverError}
          </div>
        )}
        <Button type="submit" size="lg" disabled={loading} className="mt-2 w-full">
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-8 text-center text-[13.5px] text-ink-3">
        New to InterviewAce?{" "}
        <Link to="/signup" className="text-ink hover:underline underline-offset-4">Create an account</Link>
      </p>
      </>
      )}
    </AuthLayout>
  );
};

const MailIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
    <rect x="2" y="4" width="20" height="16" rx="2"/>
    <path d="M22 6l-10 7L2 6"/>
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
