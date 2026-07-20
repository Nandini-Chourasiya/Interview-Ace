import { useState } from "react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Onboarding step-1 email field with a mandatory verification code. The user
 * enters their email, receives a 6-digit code, and must verify it before the
 * wizard lets them continue (enforced by the step validator via
 * `data.emailVerified`). Changing the email resets the verified state.
 */
export const EmailVerifyField = ({ data, update }) => {
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState(null); // { type: "error" | "ok", text }

  const email = data.email || "";
  const verified = !!data.emailVerified;
  const emailValid = EMAIL_RE.test(email);

  const sendCode = async () => {
    if (!emailValid) { setMsg({ type: "error", text: "Enter a valid email first." }); return; }
    setSending(true); setMsg(null);
    try {
      await api.post("/api/auth/register/otp/send", { email });
      setSent(true);
      setMsg({ type: "ok", text: `Code sent to ${email}. Check your inbox (and spam folder).` });
    } catch (e) {
      setMsg({ type: "error", text: e instanceof ApiError ? e.message : "Couldn't send the code — try again." });
    } finally {
      setSending(false);
    }
  };

  const verify = async () => {
    if (!/^\d{6}$/.test(code.trim())) { setMsg({ type: "error", text: "Enter the 6-digit code from your email." }); return; }
    setVerifying(true); setMsg(null);
    try {
      await api.post("/api/auth/register/otp/verify", { email, code: code.trim() });
      update({ emailVerified: true });
      setMsg({ type: "ok", text: "Email verified." });
    } catch (e) {
      setMsg({ type: "error", text: e instanceof ApiError ? e.message : "That code didn't work — try again." });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="lg:col-span-2 flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Input
            label="Email *"
            type="email"
            placeholder="you@example.com"
            value={email}
            disabled={verified}
            onChange={(e) => {
              // Any email change invalidates a prior verification.
              update({ email: e.target.value, emailVerified: false });
              setSent(false); setCode(""); setMsg(null);
            }}
          />
        </div>
        {!verified && (
          <Button type="button" variant="outline" size="md" onClick={sendCode} disabled={sending || !emailValid} className="mb-[1px]">
            {sending ? "Sending…" : sent ? "Resend" : "Send code"}
          </Button>
        )}
      </div>

      {verified ? (
        <p className="text-[12.5px] text-success">✓ Email verified — you're good to continue.</p>
      ) : sent ? (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input
              label="Verification code *"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); if (msg) setMsg(null); }}
            />
          </div>
          <Button type="button" size="md" onClick={verify} disabled={verifying || code.length !== 6} className="mb-[1px]">
            {verifying ? "Verifying…" : "Verify"}
          </Button>
        </div>
      ) : null}

      {msg && (
        <p className={cn("text-[12px] leading-[1.4]", msg.type === "error" ? "text-danger" : "text-success")}>
          {msg.text}
        </p>
      )}
      {!verified && !msg && (
        <p className="text-[12px] text-ink-3">We'll email you a 6-digit code to confirm this address before you continue.</p>
      )}
    </div>
  );
};
