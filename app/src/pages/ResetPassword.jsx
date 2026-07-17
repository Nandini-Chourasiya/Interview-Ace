import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";
import { passwordError } from "@/lib/password";

const validate = ({ password, confirm }) => {
  const e = {};
  const pwErr = passwordError(password);
  if (pwErr) e.password = pwErr;
  if (!confirm) e.confirm = "Please confirm your password";
  else if (confirm !== password) e.confirm = "Passwords don't match";
  return e;
};

export const ResetPassword = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";

  const [form, setForm] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const update = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
    if (serverError) setServerError(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) return setErrors(errs);
    if (!token) return setServerError("Invalid or expired reset link. Please request a new one.");
    setLoading(true);
    setServerError(null);
    try {
      await api.post("/api/auth/reset-password", { token, newPassword: form.password });
      setDone(true);
      setTimeout(() => nav("/login"), 3000);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.status === 400
            ? "This reset link has expired or already been used."
            : err.message
          : "Something went wrong. Please try again.";
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout eyebrow="Reset password" headline="Invalid link." brandColor="var(--color-brand-lime)">
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <p className="text-[14px] text-ink-3">This reset link is invalid or expired.</p>
          <Link to="/forgot-password">
            <Button size="md">Request a new link</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      eyebrow="Reset password"
      headline={<>Set a new password.<br /><span className="opacity-55">Make it memorable.</span></>}
      subline="Min 8 characters with an uppercase letter, a lowercase letter, and a special character."
      brandColor="var(--color-brand-lime)"
    >
      {done ? (
        <div className="flex flex-col items-center gap-5 py-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-emerald/15 text-[28px]">✓</div>
          <div>
            <h2 className="display text-[24px]">Password updated!</h2>
            <p className="mt-2 text-[14px] text-ink-3">Redirecting you to sign in…</p>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-8">
            <h2 className="display text-[32px] leading-[1.05]">Create new password</h2>
            <p className="mt-2 text-[14px] text-ink-3">Enter and confirm your new password below.</p>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-4">
            <Input label="New password" name="password" type="password" placeholder="Min 8 chars, Aa + special" autoComplete="new-password" value={form.password} onChange={update("password")} error={errors.password} />
            <Input label="Confirm password" name="confirm" type="password" placeholder="Repeat your password" autoComplete="new-password" value={form.confirm} onChange={update("confirm")} error={errors.confirm} />
            {serverError && (
              <div className="rounded-xl border border-danger/40 bg-danger/8 px-4 py-3 text-[13px] text-danger">{serverError}</div>
            )}
            <Button type="submit" size="lg" disabled={loading} className="mt-2 w-full">
              {loading ? "Saving…" : "Set new password"}
            </Button>
          </form>

          <p className="mt-8 text-center text-[13.5px] text-ink-3">
            <Link to="/login" className="text-ink hover:underline underline-offset-4">← Back to sign in</Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
};
