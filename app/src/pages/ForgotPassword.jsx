import { useState } from "react";
import { Link } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";

const validate = (email) => {
  if (!email) return "Email is required";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "Enter a valid email";
  return null;
};

export const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const err = validate(email);
    if (err) return setError(err);
    setLoading(true);
    setError(null);
    try {
      await api.post("/api/auth/forgot-password", { email });
      setSent(true);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.status === 429
            ? "Too many requests — please wait a minute."
            : err.message
          : "Something went wrong. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Reset password"
      headline={
        <>
          Forgot your password?
          <br />
          <span className="opacity-55">No worries, happens to all of us.</span>
        </>
      }
      subline="Enter your email and we'll send a reset link within 60 seconds."
      brandColor="var(--color-brand-lime)"
    >
      {sent ? (
        <div className="flex flex-col items-center gap-5 py-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-emerald/15 text-[28px]">
            ✉
          </div>
          <div>
            <h2 className="display text-[24px]">Check your inbox</h2>
            <p className="mt-2 text-[14px] text-ink-3 leading-[1.6]">
              We've sent a reset link to <strong className="text-ink">{email}</strong>. It
              expires in 30 minutes.
            </p>
          </div>
          <p className="text-[13px] text-ink-3">
            Didn't get it?{" "}
            <button
              onClick={() => setSent(false)}
              className="text-ink hover:underline underline-offset-4"
            >
              Resend
            </button>
          </p>
          <Link to="/login" className="eyebrow text-ink-3 hover:text-ink">
            ← Back to sign in
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-8">
            <h2 className="display text-[32px] leading-[1.05]">Reset your password</h2>
            <p className="mt-2 text-[14px] text-ink-3">
              We'll email you a secure link to set a new one.
            </p>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-4">
            <Input
              label="Email address"
              name="email"
              type="email"
              placeholder="arjun@example.com"
              autoComplete="email"
              autoFocus
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              error={error}
              icon={<MailIcon />}
            />

            <Button type="submit" size="lg" disabled={loading} className="mt-2 w-full">
              {loading ? "Sending…" : "Send reset link"}
            </Button>
          </form>

          <p className="mt-8 text-center text-[13.5px] text-ink-3">
            Remembered it?{" "}
            <Link to="/login" className="text-ink hover:underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
};

const MailIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M22 6l-10 7L2 6" />
  </svg>
);
