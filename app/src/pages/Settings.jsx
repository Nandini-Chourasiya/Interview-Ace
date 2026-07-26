import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
import { useRole } from "@/hooks/useRole";
import { toast } from "@/components/ui/Toast";
import { useConfirm } from "@/components/ui/Modal";
import { useAuth } from "@/lib/auth";
import { api, ApiError } from "@/lib/api";
import { passwordError } from "@/lib/password";
import { RefundDetailsBlock } from "@/components/settings/RefundDetailsBlock";

const SECTIONS = ["Profile", "Account", "Notifications", "Billing", "Danger zone"];

// ─── Inline skill chip input ──────────────────────────────────────────────────
const SkillChips = ({ skills, onChange }) => {
  const [input, setInput] = useState("");
  const inputRef = useRef(null);

  const addSkill = () => {
    const name = input.trim();
    if (!name) return;
    if (skills.includes(name)) { toast.info("Already in your list."); setInput(""); return; }
    onChange([...skills, name]);
    setInput("");
  };

  const removeSkill = (s) => onChange(skills.filter((x) => x !== s));

  const onKeyDown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); addSkill(); }
    if (e.key === "Backspace" && !input && skills.length > 0) {
      onChange(skills.slice(0, -1));
    }
  };

  return (
    <div
      className="flex flex-wrap gap-2 rounded-xl border border-line bg-bg-elevated p-3 cursor-text focus-within:border-line-strong transition-colors"
      onClick={() => inputRef.current?.focus()}
    >
      {skills.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-bg-tinted px-3 py-1.5 text-[12.5px] text-ink-2">
          {s}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); removeSkill(s); }}
            className="text-ink-4 hover:text-danger transition-colors leading-none"
            aria-label={`Remove ${s}`}
          >
            ×
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={addSkill}
        placeholder={skills.length === 0 ? "Type a skill and press Enter…" : "Add more…"}
        className="flex-1 min-w-[140px] bg-transparent text-[13px] text-ink placeholder:text-ink-4 focus:outline-none"
        aria-label="Add a skill"
      />
    </div>
  );
};

// ─── Settings ─────────────────────────────────────────────────────────────────
export const Settings = () => {
  const role = useRole();
  const nav = useNavigate();
  const confirmDialog = useConfirm();
  const { user: authUser, refreshMe, logout } = useAuth();
  const [section, setSection] = useState(0);
  const isPro = role === "professional";
  const fileInputRef = useRef(null);

  // ── Profile state — seeded from auth context ──────────────────────────────
  const [name, setName] = useState(authUser?.name || "");
  const [headline, setHeadline] = useState(
    isPro
      ? authUser?.professional?.headline || ""
      : authUser?.developer?.headline || ""
  );
  const [bio, setBio] = useState(
    isPro
      ? authUser?.professional?.bio || ""
      : authUser?.developer?.bio || ""
  );
  const [skills, setSkills] = useState(
    Array.from(authUser?.developer?.skills || [])
  );
  const [rate, setRate] = useState(authUser?.professional?.hourlyRatePaise ? Math.round(authUser.professional.hourlyRatePaise / 100) : "");
  const [domain, setDomain] = useState(
    isPro
      ? authUser?.professional?.domain || ""
      : authUser?.developer?.domain || ""
  );
  const [photoUrl, setPhotoUrl] = useState(authUser?.avatarUrl || null);
  const [saving, setSaving] = useState(false);

  // ── Links & resume — sourced from onboarding, editable here ────────────────
  const profileBlock = isPro ? authUser?.professional : authUser?.developer;
  const [linkedin, setLinkedin] = useState(profileBlock?.linkedinUrl || "");
  const [github, setGithub] = useState(profileBlock?.githubUrl || "");
  const [portfolio, setPortfolio] = useState(profileBlock?.portfolioUrl || "");
  const [resumeUrl, setResumeUrl] = useState(authUser?.developer?.resumeUrl || null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [showResume, setShowResume] = useState(false); // inline resume preview modal
  // Résumés live in private storage, so the preview can't point an <iframe> at
  // a URL — the bytes are fetched with auth and shown as a local blob: URL.
  const [resumeBlobUrl, setResumeBlobUrl] = useState(null);

  const openResume = async () => {
    setShowResume(true);
    if (resumeBlobUrl) return;
    try {
      setResumeBlobUrl(await api.blobUrl("/api/me/resume"));
    } catch {
      setShowResume(false);
      toast.error("Couldn't open your resume. Try again.");
    }
  };

  // Release the object URL when the page unmounts or the file is replaced.
  useEffect(() => () => { if (resumeBlobUrl) URL.revokeObjectURL(resumeBlobUrl); }, [resumeBlobUrl]);
  const resumeInputRef = useRef(null);

  // ── Payout details (professional) — UPI or bank, verified by an admin ──────
  const payoutFromUser = (u) => ({
    preferredPayoutMethod: u?.professional?.preferredPayoutMethod || "UPI",
    upiId: u?.professional?.upiId || "",
    bankAccountNumber: u?.professional?.bankAccountNumber || "",
    bankIfsc: u?.professional?.bankIfsc || "",
    accountHolderName: u?.professional?.accountHolderName || "",
  });
  const [payout, setPayout] = useState(() => payoutFromUser(authUser));
  const [editingPayout, setEditingPayout] = useState(false);
  const [payoutSaving, setPayoutSaving] = useState(false);

  // ── Notification preferences ────────────────────────────────────────────────
  const [notifPrefs, setNotifPrefs] = useState(null);
  const [notifLoading, setNotifLoading] = useState(false);

  // ── Billing: payment history (developer) / earnings (professional) ─────────
  const [payments, setPayments] = useState(null);
  const [openPaymentId, setOpenPaymentId] = useState(null); // expanded payment row
  const [earnings, setEarnings] = useState(null);
  const [earningTxns, setEarningTxns] = useState(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState(false);

  // ── Account state ──────────────────────────────────────────────────────────
  const [email, setEmail] = useState(authUser?.email || "");
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwErrors, setPwErrors] = useState({});
  const [pwSaving, setPwSaving] = useState(false);

  // Re-seed when auth user loads (if it was null on first render)
  useEffect(() => {
    if (!authUser) return;
    setName(authUser.name || "");
    setEmail(authUser.email || "");
    setHeadline(
      isPro ? authUser.professional?.headline || "" : authUser.developer?.headline || ""
    );
    setBio(isPro ? authUser.professional?.bio || "" : authUser.developer?.bio || "");
    setSkills(Array.from(authUser.developer?.skills || []));
    setRate(authUser.professional?.hourlyRatePaise ? Math.round(authUser.professional.hourlyRatePaise / 100) : "");
    setDomain(isPro ? authUser.professional?.domain || "" : authUser.developer?.domain || "");
    setPhotoUrl(authUser.avatarUrl || null);
    const links = isPro ? authUser.professional : authUser.developer;
    setLinkedin(links?.linkedinUrl || "");
    setGithub(links?.githubUrl || "");
    setPortfolio(links?.portfolioUrl || "");
    setResumeUrl(authUser.developer?.resumeUrl || null);
    setPayout(payoutFromUser(authUser));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id]);

  const initials = (() => {
    const parts = (name || authUser?.name || "?").trim().split(/\s+/);
    return parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  })();

  // ── Photo ──────────────────────────────────────────────────────────────────
  const onPhotoPick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { toast.error("Pick an image file."); return; }
    if (f.size > 5 * 1024 * 1024) { toast.error("Image must be under 5 MB."); return; }
    // Preview locally
    const reader = new FileReader();
    reader.onload = () => setPhotoUrl(reader.result);
    reader.readAsDataURL(f);
    // Upload immediately
    try {
      const res = await api.upload("/api/me/avatar", f);
      setPhotoUrl(res.avatarUrl || reader.result);
      toast.success("Photo updated.");
    } catch {
      toast.error("Upload failed. Try again.");
    }
  };

  const removePhoto = async () => {
    setPhotoUrl(null);
    try { await api.del("/api/me/avatar"); } catch {}
    toast.info("Photo removed.");
  };

  // ── Save profile ───────────────────────────────────────────────────────────
  const saveProfile = async () => {
    setSaving(true);
    try {
      const links = { linkedinUrl: linkedin.trim(), githubUrl: github.trim(), portfolioUrl: portfolio.trim() };
      const payload = isPro
        ? { name, headline, bio, domain, hourlyRatePaise: rate ? Math.round(Number(rate) * 100) : undefined, ...links }
        : { name, headline, bio, domain, skills, ...links };
      await api.put("/api/me/profile", payload);
      await refreshMe();
      toast.success("Profile saved.");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Save failed — try again.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  // ── Resume ─────────────────────────────────────────────────────────────────
  const onResumePick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type !== "application/pdf") { toast.error("Resume must be a PDF."); return; }
    if (f.size > 10 * 1024 * 1024) { toast.error("Resume must be under 10 MB."); return; }
    setResumeUploading(true);
    try {
      const res = await api.upload("/api/me/resume", f);
      setResumeUrl(res.resumeUrl);
      setResumeBlobUrl(null); // force a re-fetch of the replaced file
      toast.success("Resume updated.");
    } catch {
      toast.error("Resume upload failed. Try again.");
    } finally {
      setResumeUploading(false);
      e.target.value = "";
    }
  };

  // ── Payout details (professional) ───────────────────────────────────────────
  const savePayout = async () => {
    if (payout.preferredPayoutMethod === "UPI" && !payout.upiId.trim()) {
      toast.error("Enter your UPI ID."); return;
    }
    if (payout.preferredPayoutMethod === "BANK"
        && (!payout.accountHolderName.trim() || !payout.bankAccountNumber.trim() || !payout.bankIfsc.trim())) {
      toast.error("Fill in account holder, account number and IFSC."); return;
    }
    if (payout.bankAccountNumber.trim() && !/^\d{9,19}$/.test(payout.bankAccountNumber.trim())) {
      toast.error("Account number must be 9–19 digits."); return;
    }
    setPayoutSaving(true);
    try {
      // Changing details resets admin verification server-side.
      await api.put("/api/me/profile", {
        preferredPayoutMethod: payout.preferredPayoutMethod,
        upiId: payout.upiId.trim(),
        bankAccountNumber: payout.bankAccountNumber.trim(),
        bankIfsc: payout.bankIfsc.trim(),
        accountHolderName: payout.accountHolderName.trim(),
      });
      await refreshMe();
      setEditingPayout(false);
      toast.success("Payout details saved — pending admin verification.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save payout details.");
    } finally {
      setPayoutSaving(false);
    }
  };

  // ── Notification preferences ────────────────────────────────────────────────
  useEffect(() => {
    if (section !== 2 || notifPrefs || notifLoading) return;
    setNotifLoading(true);
    api.get("/api/me/notification-preferences")
      .then(setNotifPrefs)
      .catch(() => toast.error("Couldn't load notification settings."))
      .finally(() => setNotifLoading(false));
  }, [section, notifPrefs, notifLoading]);

  const toggleNotifPref = async (key) => {
    const prev = notifPrefs;
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    try {
      await api.put("/api/me/notification-preferences", next);
    } catch {
      setNotifPrefs(prev);
      toast.error("Couldn't save — try again.");
    }
  };

  // ── Billing data ─────────────────────────────────────────────────────────────
  // Loads at most once per attempt: a failure sets billingError (rendered
  // inline with a Retry button) instead of re-running the effect forever and
  // stacking error toasts.
  useEffect(() => {
    if (section !== 3 || billingLoading || billingError || payments || earnings) return;
    setBillingLoading(true);
    const load = isPro
      ? Promise.all([
          api.get("/api/payments/earnings"),
          api.get("/api/payments/earnings/transactions?size=20"),
        ]).then(([e, t]) => { setEarnings(e); setEarningTxns(t.content || []); })
      : api.get("/api/payments?size=20").then((p) => setPayments(p.content || []));
    load.catch(() => setBillingError(true)).finally(() => setBillingLoading(false));
  }, [section, isPro, billingLoading, billingError, payments, earnings]);

  const fmtInr = (paise) => `₹${((paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
  const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

  // ── Password change ────────────────────────────────────────────────────────
  const validatePw = () => {
    const e = {};
    if (!pwForm.current) e.current = "Required";
    const nextErr = passwordError(pwForm.next);
    if (nextErr) e.next = nextErr;
    if (!pwForm.confirm) e.confirm = "Required";
    else if (pwForm.confirm !== pwForm.next) e.confirm = "Passwords don't match";
    return e;
  };

  const changePassword = async (e) => {
    e.preventDefault();
    const errs = validatePw();
    if (Object.keys(errs).length) { setPwErrors(errs); return; }
    setPwSaving(true);
    setPwErrors({});
    try {
      await api.post("/api/auth/change-password", {
        currentPassword: pwForm.current,
        newPassword: pwForm.next,
      });
      setPwForm({ current: "", next: "", confirm: "" });
      toast.success("Password updated.");
    } catch (err) {
      const msg = err instanceof ApiError
        ? err.status === 401 ? "Current password is incorrect." : err.message
        : "Password change failed.";
      setPwErrors({ current: msg });
    } finally {
      setPwSaving(false);
    }
  };

  // ── Danger zone ────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    const ok = await confirmDialog({
      title: "Delete your account?",
      body: "This will permanently delete your profile, history, and payouts. Cannot be undone.",
      confirmText: "Delete forever",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.del("/api/me");
      toast.success("Your account and all data have been deleted.");
      await logout();
      nav("/", { replace: true });
    } catch {
      toast.error("Could not delete your account — contact support.");
    }
  };

  const pause = async () => {
    const ok = await confirmDialog({
      title: "Pause for 7 days?",
      body: "Hide your profile from search and matching. Existing sessions are unaffected.",
      confirmText: "Pause",
      danger: false,
    });
    if (!ok) return;
    try {
      await api.post("/api/me/pause");
      toast.success("Profile paused. You'll be back automatically in 7 days.");
    } catch {
      toast.error("Could not pause — try again.");
    }
  };

  return (
    <AppShell title="Settings" subtitle="Account, profile, notifications.">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
        {/* Sidebar */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <ul className="space-y-0.5">
            {SECTIONS.map((s, i) => (
              <li key={s}>
                <button
                  onClick={() => setSection(i)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13.5px] transition-colors",
                    section === i ? "bg-bg-tinted text-ink font-medium" : "text-ink-3 hover:text-ink"
                  )}
                >
                  <span className={cn("h-1 w-1 rounded-full", section === i ? "bg-ink" : "bg-line")} />
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Content */}
        <section className="max-w-[680px] space-y-8">

          {/* ── PROFILE ──────────────────────────────────────────────────── */}
          {section === 0 && (
            <>
              <Block title="Profile photo" desc="Shown across the platform.">
                <div className="flex items-center gap-5">
                  {photoUrl ? (
                    <img src={photoUrl} alt={name || "Avatar"} className="h-20 w-20 rounded-full object-cover ring-2 ring-bg-elevated" />
                  ) : (
                    <Avatar initials={initials} color="#d6f33d" size="xl" />
                  )}
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={onPhotoPick} className="hidden" aria-label="Upload profile photo" />
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                      {photoUrl ? "Replace" : "Upload new"}
                    </Button>
                    {photoUrl && (
                      <Button variant="ghost" size="sm" onClick={removePhoto}>Remove</Button>
                    )}
                  </div>
                </div>
              </Block>

              <Block title="Basics" desc="The essentials.">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Input
                    label="Full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                  />
                  <Input
                    label="Headline"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={isPro ? "Staff SWE · Stripe" : "Developer · targeting Stripe"}
                  />
                  <div className="md:col-span-2">
                    <label className="eyebrow text-ink-3 mb-2 block">Bio</label>
                    <textarea
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="A short bio shown on your profile…"
                      className="field-focus w-full resize-none rounded-xl border border-line bg-bg-elevated p-3 text-[14px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                    />
                  </div>
                </div>
              </Block>

              <Block title="Links" desc="Shown on your profile — pulled from onboarding, editable anytime.">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Input label="LinkedIn URL" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="https://linkedin.com/in/…" />
                  <Input label="GitHub URL" value={github} onChange={(e) => setGithub(e.target.value)} placeholder="https://github.com/…" />
                  <Input label="Portfolio URL" value={portfolio} onChange={(e) => setPortfolio(e.target.value)} placeholder="https://…" />
                </div>
              </Block>

              {!isPro && (
                <Block title="Resume" desc="AI reads this to tailor interviews to your background.">
                  <div className="flex items-center gap-4">
                    {resumeUrl ? (
                      <button type="button" onClick={openResume} className="flex flex-1 items-center gap-3 rounded-xl border border-line bg-bg px-4 py-3 text-left text-[13.5px] text-ink hover:border-line-strong transition-colors">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>
                        View current resume
                      </button>
                    ) : (
                      <p className="flex-1 text-[13px] text-ink-3">No resume uploaded yet.</p>
                    )}
                    <input ref={resumeInputRef} type="file" accept="application/pdf" onChange={onResumePick} className="hidden" aria-label="Upload resume" />
                    <Button variant="outline" size="sm" disabled={resumeUploading} onClick={() => resumeInputRef.current?.click()}>
                      {resumeUploading ? "Uploading…" : resumeUrl ? "Replace" : "Upload"}
                    </Button>
                  </div>
                </Block>
              )}

              <Block
                title={isPro ? "Rate & domain" : "Skills & domain"}
                desc={isPro ? "Buyers see this." : "Affects AI question targeting and matching."}
              >
                {isPro ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Input
                      label="Hourly rate (₹)"
                      type="number"
                      min={0}
                      value={rate}
                      onChange={(e) => setRate(e.target.value)}
                    />
                    <Input
                      label="Primary domain"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      placeholder="e.g. System Design"
                    />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Input
                      label="Primary domain"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      placeholder="e.g. Backend, DSA, Frontend"
                    />
                    <div>
                      <label className="eyebrow text-ink-3 mb-2 block">Skills</label>
                      <SkillChips skills={skills} onChange={setSkills} />
                      <p className="mt-1.5 eyebrow text-ink-4">Press Enter or Tab to add · Backspace to remove last</p>
                    </div>
                  </div>
                )}
              </Block>
            </>
          )}

          {/* ── ACCOUNT ──────────────────────────────────────────────────── */}
          {section === 1 && (
            <>
              <Block title="Email" desc="Used for sign in and notifications.">
                <Input
                  value={email}
                  type="email"
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                />
                <p className="mt-2 eyebrow text-ink-4">Email change requires re-verification. Save to trigger confirmation email.</p>
              </Block>

              <Block title="Password" desc="Change anytime. Min 8 characters.">
                <form onSubmit={changePassword} className="space-y-3">
                  <Input
                    label="Current password"
                    type="password"
                    autoComplete="current-password"
                    value={pwForm.current}
                    onChange={(e) => { setPwForm((f) => ({ ...f, current: e.target.value })); if (pwErrors.current) setPwErrors((er) => ({ ...er, current: undefined })); }}
                    error={pwErrors.current}
                  />
                  <Input
                    label="New password"
                    type="password"
                    autoComplete="new-password"
                    value={pwForm.next}
                    onChange={(e) => { setPwForm((f) => ({ ...f, next: e.target.value })); if (pwErrors.next) setPwErrors((er) => ({ ...er, next: undefined })); }}
                    error={pwErrors.next}
                  />
                  <Input
                    label="Confirm new password"
                    type="password"
                    autoComplete="new-password"
                    value={pwForm.confirm}
                    onChange={(e) => { setPwForm((f) => ({ ...f, confirm: e.target.value })); if (pwErrors.confirm) setPwErrors((er) => ({ ...er, confirm: undefined })); }}
                    error={pwErrors.confirm}
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={pwSaving}>
                    {pwSaving ? "Updating…" : "Update password"}
                  </Button>
                </form>
              </Block>

            </>
          )}

          {/* ── NOTIFICATIONS ─────────────────────────────────────────────── */}
          {section === 2 && (
            <Block title="Notification channels" desc="Pick what reaches you.">
              {notifLoading && !notifPrefs && (
                <p className="py-6 text-center text-[13px] text-ink-3">Loading…</p>
              )}
              {notifPrefs && (
                <>
                  <div className="mb-3 grid grid-cols-[1fr_64px_64px] items-center gap-4 border-b border-line pb-2">
                    <span />
                    <span className="eyebrow text-ink-3 text-center">Email</span>
                    <span className="eyebrow text-ink-3 text-center">Push</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {[
                      { l: "New session requests", eKey: "sessionRequestsEmail", pKey: "sessionRequestsPush" },
                      { l: "Session reminders (1h before)", eKey: "sessionRemindersEmail", pKey: "sessionRemindersPush" },
                      { l: "Community replies to your posts", eKey: "communityRepliesEmail", pKey: "communityRepliesPush" },
                      { l: "Product updates", eKey: "productUpdatesEmail", pKey: "productUpdatesPush" },
                    ].map((row) => (
                      <li key={row.eKey} className="grid grid-cols-[1fr_64px_64px] items-center gap-4 py-3">
                        <p className="text-[13.5px] text-ink">{row.l}</p>
                        <div className="flex justify-center"><Toggle checked={notifPrefs[row.eKey]} onChange={() => toggleNotifPref(row.eKey)} label={`${row.l} email`} /></div>
                        <div className="flex justify-center"><Toggle checked={notifPrefs[row.pKey]} onChange={() => toggleNotifPref(row.pKey)} label={`${row.l} push`} /></div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Block>
          )}

          {/* ── BILLING ───────────────────────────────────────────────────── */}
          {section === 3 && (
            <>
              <Block title="Payment method" desc={isPro ? "Where your earnings get paid out." : "Used to pay professionals."}>
                {isPro ? (
                  <div className="rounded-xl border border-line bg-bg-elevated p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13.5px] text-ink">Payout destination · settlements are transferred here</p>
                      <span className={`pill px-2 py-0.5 eyebrow ${authUser?.professional?.payoutVerified ? "bg-brand-emerald/15 text-brand-emerald" : "bg-warning/15 text-warning"}`}>
                        {authUser?.professional?.payoutVerified ? "Verified" : "Pending verification"}
                      </span>
                    </div>
                    {editingPayout ? (
                      <div className="mt-3 flex flex-col gap-3">
                        <div className="flex gap-1.5">
                          {["UPI", "BANK"].map((m) => (
                            <button key={m} type="button"
                              onClick={() => setPayout((f) => ({ ...f, preferredPayoutMethod: m }))}
                              className={`pill px-3 py-1 text-[12px] transition-colors ${payout.preferredPayoutMethod === m ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink"}`}>
                              {m === "UPI" ? "UPI" : "Bank account"}
                            </button>
                          ))}
                        </div>
                        {payout.preferredPayoutMethod === "UPI" ? (
                          <Input label="UPI ID" value={payout.upiId} placeholder="you@upi"
                            onChange={(e) => setPayout((f) => ({ ...f, upiId: e.target.value }))} />
                        ) : (
                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                            <Input label="Account holder name" value={payout.accountHolderName} placeholder="As per bank records"
                              onChange={(e) => setPayout((f) => ({ ...f, accountHolderName: e.target.value }))} />
                            <Input label="Account number" value={payout.bankAccountNumber} inputMode="numeric" placeholder="9–19 digits" maxLength={19}
                              onChange={(e) => setPayout((f) => ({ ...f, bankAccountNumber: e.target.value.replace(/\D/g, "").slice(0, 19) }))} />
                            <Input label="IFSC" value={payout.bankIfsc} placeholder="HDFC0001234"
                              onChange={(e) => setPayout((f) => ({ ...f, bankIfsc: e.target.value }))} />
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <Button size="sm" disabled={payoutSaving} onClick={savePayout}>{payoutSaving ? "Saving…" : "Save"}</Button>
                          <Button variant="ghost" size="sm" onClick={() => { setEditingPayout(false); setPayout(payoutFromUser(authUser)); }}>Cancel</Button>
                        </div>
                        <p className="eyebrow text-ink-4">Changing details requires re-verification by an admin before payouts resume.</p>
                      </div>
                    ) : (
                      <>
                        <p className="mt-1 eyebrow text-ink-3">
                          {payout.preferredPayoutMethod === "BANK"
                            ? (payout.bankAccountNumber
                                ? `Bank · ${payout.accountHolderName || "—"} · ••••${payout.bankAccountNumber.slice(-4)} · ${payout.bankIfsc}`
                                : "Not set — add a payout method")
                            : (payout.upiId ? `UPI · ${payout.upiId}` : "Not set — add a payout method")}
                        </p>
                        <Button variant="outline" size="sm" className="mt-3" onClick={() => setEditingPayout(true)}>
                          {(payout.upiId || payout.bankAccountNumber) ? "Update payout details" : "Add payout details"}
                        </Button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-line bg-bg-elevated p-4">
                    <p className="text-[13.5px] text-ink">Charged per session via Razorpay</p>
                    <p className="mt-1 eyebrow text-ink-3">Pay at booking time — no card stored here</p>
                  </div>
                )}
              </Block>

              <Block title={isPro ? "Earnings summary" : "Payment history"} desc={isPro ? "Lifetime + this month." : "Past sessions."}>
                {billingLoading && (
                  <p className="py-6 text-center text-[13px] text-ink-3">Loading…</p>
                )}

                {!billingLoading && billingError && (
                  <div className="rounded-xl border border-dashed border-line p-6 text-center">
                    <p className="text-[13.5px] text-ink-2">Couldn&rsquo;t load billing data.</p>
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => setBillingError(false)}>
                      Try again
                    </Button>
                  </div>
                )}

                {!billingLoading && !billingError && isPro && earnings && (
                  <>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      {[
                        ["Total earned", fmtInr(earnings.totalEarnedPaise)],
                        ["This month", fmtInr(earnings.thisMonthPaise)],
                        ["Last month", fmtInr(earnings.lastMonthPaise)],
                        ["Sessions", earnings.totalSessions ?? 0],
                      ].map(([l, v]) => (
                        <div key={l} className="rounded-xl border border-line bg-bg-elevated p-3">
                          <p className="eyebrow text-ink-3">{l}</p>
                          <p className="mt-1 text-[16px] font-medium text-ink">{v}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 rounded-xl border border-line bg-bg-elevated overflow-hidden">
                      {!earningTxns?.length ? (
                        <p className="py-8 text-center text-[13px] text-ink-3">No earnings yet.</p>
                      ) : (
                        <ul className="divide-y divide-line">
                          {earningTxns.map((t) => (
                            <li key={t.paymentId} className="flex items-center justify-between gap-3 px-4 py-3">
                              <div className="min-w-0">
                                <p className="truncate text-[13px] text-ink">{t.developerName || "Developer"} · {t.domain || "Session"}</p>
                                <p className="eyebrow text-ink-4">{fmtDate(t.date)}{t.durationMin ? ` · ${t.durationMin} min` : ""}</p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-[13px] font-medium text-ink">{fmtInr(t.amountPaise)}</p>
                                <p className="eyebrow text-ink-4">{t.status}</p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )}

                {!billingLoading && !billingError && !isPro && (
                  <div className="rounded-xl border border-line bg-bg-elevated overflow-hidden">
                    {!payments?.length ? (
                      <p className="py-8 text-center text-[13px] text-ink-3">No payments yet.</p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {payments.map((p) => {
                          const open = openPaymentId === p.id;
                          return (
                            <li key={p.id}>
                              <button
                                type="button"
                                onClick={() => setOpenPaymentId(open ? null : p.id)}
                                aria-expanded={open}
                                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-bg-tinted/40"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] text-ink">{p.payeeName ? `Paid ${p.payeeName}` : `Session #${p.sessionId}`}</p>
                                  <p className="eyebrow text-ink-4">Session #{p.sessionId} · {fmtDate(p.createdAt)}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2 text-right">
                                  <div>
                                    <p className="text-[13px] font-medium text-ink">{fmtInr(p.amountPaise)}</p>
                                    <p className={cn("eyebrow", p.status === "SUCCESS" ? "text-success" : p.status === "FAILED" ? "text-danger" : "text-ink-4")}>{p.status}</p>
                                  </div>
                                  <svg className={cn("shrink-0 text-ink-4 transition-transform", open && "rotate-180")} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 9l6 6 6-6" /></svg>
                                </div>
                              </button>
                              {open && (
                                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-line bg-bg-tinted/30 px-4 py-3 text-[12.5px]">
                                  <dt className="text-ink-3">Paid to</dt>
                                  <dd className="text-ink">{p.payeeName || "—"}</dd>
                                  <dt className="text-ink-3">Session</dt>
                                  <dd className="text-ink">#{p.sessionId}</dd>
                                  <dt className="text-ink-3">Amount</dt>
                                  <dd className="text-ink">{fmtInr(p.amountPaise)}</dd>
                                  <dt className="text-ink-3">Status</dt>
                                  <dd className={cn(p.status === "SUCCESS" ? "text-success" : p.status === "FAILED" ? "text-danger" : "text-ink")}>{p.status}</dd>
                                  {p.razorpayPaymentId && (<>
                                    <dt className="text-ink-3">Payment reference</dt>
                                    <dd className="break-all font-mono text-ink">{p.razorpayPaymentId}</dd>
                                  </>)}
                                  {p.razorpayOrderId && (<>
                                    <dt className="text-ink-3">Order ID</dt>
                                    <dd className="break-all font-mono text-ink">{p.razorpayOrderId}</dd>
                                  </>)}
                                  <dt className="text-ink-3">Date</dt>
                                  <dd className="text-ink">{fmtDate(p.createdAt)}</dd>
                                </dl>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </Block>

              <RefundDetailsBlock />
            </>
          )}

          {/* ── DANGER ZONE ───────────────────────────────────────────────── */}
          {section === 4 && (
            <>
              <Block title="Pause profile" desc="Hide from search and matching. Existing sessions stay intact.">
                <Button variant="outline" onClick={pause}>Pause for 7 days</Button>
              </Block>

              <div className="rounded-2xl border border-danger/30 bg-danger/[0.04] p-6">
                <p className="display text-[18px] text-danger">Delete account</p>
                <p className="mt-2 text-[13.5px] leading-[1.55] text-ink-2">
                  Permanently delete your profile, history and payouts. This cannot be undone.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 !border-danger !text-danger"
                  onClick={handleDelete}
                >
                  Delete my account
                </Button>
              </div>
            </>
          )}

          {/* Save bar — only on profile / account tabs */}
          {(section === 0 || section === 1) && (
            <div className="flex justify-between border-t border-line pt-6">
              <Link to={isPro ? "/dashboard/professional" : "/dashboard/developer"}>
                <Button variant="ghost">← Back to dashboard</Button>
              </Link>
              <Button onClick={saveProfile} disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* Resume preview — shown inline in a modal instead of downloading. */}
      {showResume && resumeBlobUrl && (
        <div
          onClick={() => setShowResume(false)}
          className="modal-backdrop fixed inset-0 z-[9996] flex items-center justify-center bg-black/55 p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-panel relative flex h-[85vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-line bg-bg-elevated shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <p className="text-[14px] font-medium text-ink">Your resume</p>
              <div className="flex items-center gap-2">
                <a href={resumeBlobUrl} target="_blank" rel="noreferrer" className="eyebrow text-ink-3 hover:text-ink transition-colors">Open in new tab ↗</a>
                <button onClick={() => setShowResume(false)} className="pill flex h-8 w-8 items-center justify-center border border-line hover:border-line-strong" aria-label="Close resume preview">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
            </div>
            <iframe title="Resume preview" src={resumeBlobUrl} className="w-full flex-1 bg-bg" />
          </div>
        </div>
      )}
    </AppShell>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────
const Block = ({ title, desc, children }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-6">
    <div className="mb-5">
      <p className="display text-[17px] text-ink">{title}</p>
      <p className="mt-1 text-[12.5px] text-ink-3">{desc}</p>
    </div>
    {children}
  </div>
);

/**
 * Switch. The ON state uses the design system's `success` token rather than
 * `--accent`: in light mode `--accent` resolves to #0a0a0a, so an "accent"
 * switch was a solid black slab — visually the heaviest element on a page of
 * quiet type. Green also carries the meaning ("this channel is on"), which is
 * how Slack/GitHub/Stripe treat the same control.
 *
 * `label` is the accessible name only (aria-label) — never rendered as visible
 * text, which used to overflow the compact Email/Push columns and overlap the
 * switches.
 */
const Toggle = ({ label, checked, onChange, disabled = false }) => {
  const on = !!checked;
  return (
    <button
      type="button"
      onClick={() => { if (!disabled) onChange?.(!on); }}
      disabled={disabled}
      // role="switch" is described by aria-checked, not aria-pressed (which
      // belongs to toggle *buttons*) — screen readers announced neither
      // on/off state reliably before.
      role="switch"
      aria-checked={on}
      aria-label={label || "Toggle"}
      className={cn(
        "switch-track group relative inline-flex h-5 w-9 shrink-0 items-center rounded-full",
        // Only the track fill animates. `transition-colors` would also sweep in
        // outline-color, which fades the keyboard focus ring in over 200ms —
        // a focus indicator has to appear the instant focus lands.
        "transition-[background-color] duration-200 ease-out",
        on ? "bg-success" : "bg-line-strong",
        !disabled && !on && "hover:bg-ink-4",
        !disabled && on && "hover:brightness-110",
        disabled && "cursor-not-allowed opacity-45"
      )}
    >
      {/* Hairline rim: keeps the OFF track legible against bg-elevated in both
          themes without darkening the fill itself. */}
      <span className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-ink/[0.08]" />
      {/* The knob's shadow is what stops the control reading as a flat slab. */}
      <span
        className={cn(
          "pointer-events-none absolute h-4 w-4 rounded-full bg-white",
          "shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform duration-200",
          "ease-[cubic-bezier(0.34,1.36,0.64,1)]",
          on ? "translate-x-[18px]" : "translate-x-0.5"
        )}
      />
    </button>
  );
};
