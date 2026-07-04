import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
import { useRole, setRole as persistRole } from "@/hooks/useRole";
import { toast } from "@/components/ui/Toast";
import { useConfirm } from "@/components/ui/Modal";
import { useAuth } from "@/lib/auth";
import { api, ApiError } from "@/lib/api";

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
      const payload = isPro
        ? { name, headline, bio, domain, hourlyRatePaise: rate ? Math.round(Number(rate) * 100) : undefined }
        : { name, headline, bio, domain, skills };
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

  // ── Password change ────────────────────────────────────────────────────────
  const validatePw = () => {
    const e = {};
    if (!pwForm.current) e.current = "Required";
    if (!pwForm.next) e.next = "Required";
    else if (pwForm.next.length < 8) e.next = "Min 8 characters";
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

  const switchRole = () => {
    const next = isPro ? "developer" : "professional";
    persistRole(next);
    nav(next === "professional" ? "/dashboard/professional" : "/dashboard/developer");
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

              <Block title="Switch role" desc={`You're signed in as ${role}. Switch to ${isPro ? "developer" : "professional"} mode.`}>
                <Button variant="outline" onClick={switchRole}>
                  Switch to {isPro ? "developer" : "professional"} →
                </Button>
              </Block>
            </>
          )}

          {/* ── NOTIFICATIONS ─────────────────────────────────────────────── */}
          {section === 2 && (
            <Block title="Notification channels" desc="Pick what reaches you.">
              <div className="mb-3 grid grid-cols-[1fr_64px_64px] items-center gap-4 border-b border-line pb-2">
                <span />
                <span className="eyebrow text-ink-3 text-center">Email</span>
                <span className="eyebrow text-ink-3 text-center">Push</span>
              </div>
              <ul className="divide-y divide-line">
                {[
                  { l: "New session requests", e: true, p: true },
                  { l: "Session reminders (1h before)", e: true, p: true },
                  { l: "AI report ready", e: true, p: false },
                  { l: "Weekly summary", e: true, p: false },
                  { l: "Community replies to your posts", e: false, p: true },
                  { l: "Product updates", e: false, p: false },
                ].map((row, i) => (
                  <li key={i} className="grid grid-cols-[1fr_64px_64px] items-center gap-4 py-3">
                    <p className="text-[13.5px] text-ink">{row.l}</p>
                    <div className="flex justify-center"><Toggle defaultChecked={row.e} /></div>
                    <div className="flex justify-center"><Toggle defaultChecked={row.p} /></div>
                  </li>
                ))}
              </ul>
            </Block>
          )}

          {/* ── BILLING ───────────────────────────────────────────────────── */}
          {section === 3 && (
            <>
              <Block title="Payment method" desc={isPro ? "Where your earnings get paid out." : "Used to pay professionals."}>
                {isPro ? (
                  <div className="rounded-xl border border-line bg-bg-elevated p-4">
                    <p className="text-[13.5px] text-ink">Razorpay payout · UPI</p>
                    <p className="mt-1 eyebrow text-ink-3">{authUser?.professional?.upiId || "Not set — add a payout method"}</p>
                    <Button variant="outline" size="sm" className="mt-3">Update payout details</Button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-line bg-bg-elevated p-4">
                    <p className="text-[13.5px] text-ink">Charged per session via Razorpay</p>
                    <p className="mt-1 eyebrow text-ink-3">Pay at booking time — no card stored here</p>
                    <Button variant="outline" size="sm" className="mt-3">Manage via Razorpay →</Button>
                  </div>
                )}
              </Block>

              <Block title={isPro ? "Earnings summary" : "Payment history"} desc={isPro ? "Last 30 days." : "Past sessions."}>
                <div className="rounded-xl border border-line bg-bg-elevated overflow-hidden">
                  <div className="flex items-center justify-center py-8 text-center px-6">
                    <div>
                      <p className="text-[13.5px] text-ink-3">Payment history loads from your account.</p>
                      <p className="eyebrow text-ink-4 mt-1">Connect to view transactions.</p>
                    </div>
                  </div>
                </div>
              </Block>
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

const Toggle = ({ label, defaultChecked }) => {
  const [on, setOn] = useState(!!defaultChecked);
  return (
    <button
      type="button"
      onClick={() => setOn((v) => !v)}
      className="inline-flex items-center gap-2"
      aria-pressed={on}
      aria-label={label || "Toggle"}
      role="switch"
    >
      <span className={cn("relative inline-block h-5 w-9 rounded-full transition-colors", on ? "bg-ink" : "bg-line-strong")}>
        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-bg transition-transform duration-220", on ? "translate-x-[18px]" : "translate-x-0.5")} />
      </span>
      {label && <span className="eyebrow text-ink-3">{label}</span>}
    </button>
  );
};
