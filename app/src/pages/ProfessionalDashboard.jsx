import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardMarquee } from "@/components/layout/DashboardMarquee";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { StatCard, Widget } from "@/components/dashboard/StatCard";
import { useSkeletonGate } from "@/hooks/useFirstMount";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { Bars } from "@/components/ui/Sparkline";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "@/components/ui/Toast";
import { fmtDateTimeShort } from "@/lib/datetime";

// Minutes a professional session stays joinable past scheduled start + booked
// duration. Mirrors the backend SessionService.JOIN_GRACE_MIN — keep in sync.
const JOIN_GRACE_MIN = 5;

// ─── Verification panel ───────────────────────────────────────────────────────
// The professional's live verification state: status, estimated review time,
// per-document checklist, uploads and submission. Documents are private —
// admins and the owner are the only ones who can ever read them.
const VERIF_STATUS_UI = {
  PENDING: { label: "Not submitted", tone: "bg-warning/15 text-warning" },
  UNDER_REVIEW: { label: "Under review", tone: "bg-brand-violet/15 text-brand-violet" },
  ADDITIONAL_DOCUMENT_REQUIRED: { label: "Documents needed", tone: "bg-danger/15 text-danger" },
  VERIFIED: { label: "Verified", tone: "bg-brand-emerald/15 text-brand-emerald" },
  REJECTED: { label: "Rejected", tone: "bg-danger/15 text-danger" },
  SUSPENDED: { label: "Suspended", tone: "bg-danger/15 text-danger" },
  EXPIRED: { label: "Expired", tone: "bg-warning/15 text-warning" },
};
const DOC_TYPES = [
  { id: "RESUME", label: "Resume", required: true },
  // Employment proofs — at least ONE of these is mandatory:
  { id: "COMPANY_ID", label: "Company ID card", proof: true },
  { id: "OFFER_LETTER", label: "Offer letter", proof: true },
  { id: "EXPERIENCE_LETTER", label: "Experience letter", proof: true },
  { id: "RELIEVING_LETTER", label: "Relieving letter", proof: true },
  { id: "SALARY_SLIP", label: "Salary slip (salary can be hidden)", proof: true },
  { id: "OFFICIAL_EMAIL", label: "Official company email proof", proof: true },
  // Optional extras:
  { id: "CERTIFICATE", label: "Certificate" },
  { id: "OTHER", label: "Other" },
];

const VerificationCard = () => {
  const [me, setMe] = useState(null);
  const [docType, setDocType] = useState("RESUME");
  const [busy, setBusy] = useState(false);
  const fileRef = { current: null };

  const load = useCallback(() => {
    api.get("/api/verification/me").then(setMe).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!me) return null;
  const ui = VERIF_STATUS_UI[me.status] || VERIF_STATUS_UI.PENDING;

  // Fully verified: just a slim confirmation strip with the expiry date.
  if (me.status === "VERIFIED") {
    return (
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-emerald/30 bg-brand-emerald/8 px-5 py-3">
        <span className={`pill px-2.5 py-1 eyebrow ${ui.tone}`}>✓ Verified</span>
        <p className="text-[12.5px] text-ink-3">
          {me.expiresAt ? `Valid until ${new Date(me.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} — you'll be asked to re-verify after that (or if you change companies).` : "Your profile is live."}
        </p>
      </div>
    );
  }

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      await api.upload(`/api/verification/documents?type=${docType}`, file);
      toast.success("Document uploaded.");
      load();
    } catch (e) {
      toast.error(e.message || "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      const res = await api.post("/api/verification/submit");
      setMe(res);
      toast.success("Verification submitted — we'll notify you when it's reviewed.");
    } catch (e) {
      toast.error(e.message || "Couldn't submit.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-5 rounded-2xl border border-line bg-bg-elevated p-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[15px] font-medium text-ink">Verification</p>
        <span className={`pill px-2.5 py-1 eyebrow ${ui.tone}`}>{ui.label}</span>
        {["PENDING", "UNDER_REVIEW"].includes(me.status) && (
          <span className="eyebrow text-ink-4">Estimated review time · {me.estimatedReviewDays} {me.estimatedReviewDays === 1 ? "day" : "days"}</span>
        )}
      </div>
      {me.reason && (
        <p className="mt-2 rounded-xl bg-bg-tinted/60 px-3 py-2 text-[12.5px] text-ink-2">{me.reason}</p>
      )}

      {/* Requirements: resume (exactly one) + at least one employment proof */}
      <div className="mt-3 flex flex-wrap gap-2">
        <span className={`pill px-2.5 py-1 eyebrow ${me.hasResume ? "bg-brand-emerald/15 text-brand-emerald" : "bg-warning/15 text-warning"}`}>
          {me.hasResume ? "✓" : "○"} Resume (required)
        </span>
        <span className={`pill px-2.5 py-1 eyebrow ${me.hasEmploymentProof ? "bg-brand-emerald/15 text-brand-emerald" : "bg-warning/15 text-warning"}`}>
          {me.hasEmploymentProof ? "✓" : "○"} Employment proof — any one (required)
        </span>
      </div>

      {/* Documents checklist */}
      <div className="mt-4">
        <p className="eyebrow text-ink-3 mb-2">Documents</p>
        {me.documents.length === 0 ? (
          <p className="text-[12.5px] text-ink-3">
            No documents yet — upload your resume plus any one employment proof
            (company ID, offer letter, experience letter, relieving letter, salary slip or official email proof).
          </p>
        ) : (
          <ul className="space-y-1.5">
            {me.documents.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-[12.5px] text-ink-2">
                <span className={
                  d.status === "VERIFIED" ? "text-brand-emerald" : d.status === "REJECTED" ? "text-danger" : "text-warning"
                }>
                  {d.status === "VERIFIED" ? "✓" : d.status === "REJECTED" ? "✕" : "○"}
                </span>
                <span className="font-medium">{DOC_TYPES.find((t) => t.id === d.type)?.label || d.type}</span>
                {DOC_TYPES.find((t) => t.id === d.type)?.proof && (
                  <span className="pill bg-brand-violet/15 px-1.5 py-0.5 eyebrow text-[9px] text-brand-violet">employment proof</span>
                )}
                <span className="truncate text-ink-4">{d.originalName}</span>
                <span className="eyebrow text-ink-4">{d.status.toLowerCase()}</span>
                {d.note && <span className="eyebrow text-danger truncate" title={d.note}>· {d.note}</span>}
                {d.status !== "VERIFIED" && me.status !== "VERIFIED" && (
                  <button
                    onClick={async () => {
                      try { await api.del(`/api/verification/documents/${d.id}`); load(); }
                      catch (e) { toast.error(e.message || "Couldn't remove."); }
                    }}
                    className="eyebrow text-ink-4 hover:text-danger" title="Remove document">
                    remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Upload + submit */}
      {me.status !== "SUSPENDED" && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <select value={docType} onChange={(e) => setDocType(e.target.value)}
            className="rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink focus:outline-none"
            aria-label="Document type">
            {DOC_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <input ref={(n) => (fileRef.current = n)} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? "…" : "Upload document"}
          </Button>
          {me.canSubmit && (
            <Button size="sm" disabled={busy} onClick={submit}>Submit for review →</Button>
          )}
          <span className="eyebrow text-ink-4">PDF or image · verified by an admin · visible only to you and admins</span>
        </div>
      )}
    </div>
  );
};

const MONTH_NAME = new Date().toLocaleString("en-US", { month: "long" });
const LAST_MONTH_NAME = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)
  .toLocaleString("en-US", { month: "long" });

/** Aggregate paid transactions into per-day revenue (₹) for the last 30 days. */
const dailyRevenue = (transactions) => {
  const days = 30;
  const buckets = Array.from({ length: days }, () => 0);
  const dayMs = 24 * 60 * 60 * 1000;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (const t of transactions || []) {
    const when = new Date(t.paidAt || t.createdAt);
    if (isNaN(when)) continue;
    const idx = days - 1 - Math.floor((today.getTime() - when.setHours(0, 0, 0, 0)) / dayMs);
    if (idx >= 0 && idx < days) buckets[idx] += Math.round((t.amountPaise || 0) / 100);
  }
  return buckets.some((v) => v > 0) ? buckets : [];
};

export const ProfessionalDashboard = () => {
  const { user: authUser } = useAuth();
  const ready = useSkeletonGate("dashboard:professional", 550);

  const [stats, setStats] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [upcomingSessions, setUpcomingSessions] = useState([]);
  const [earningsSeries, setEarningsSeries] = useState([]);
  const [decliningId, setDecliningId] = useState(null);

  const loadRequests = useCallback(async () => {
    const reqs = await api.get("/api/sessions/requests/incoming?size=10").catch(() => ({ content: [] }));
    setIncomingRequests((reqs.content || []).filter((r) => r.status === "PENDING"));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, reqs, sess, tx] = await Promise.all([
          api.get("/api/me/stats").catch(() => null),
          api.get("/api/sessions/requests/incoming?size=10").catch(() => ({ content: [] })),
          api.get("/api/sessions?size=10").catch(() => ({ content: [] })),
          api.get("/api/payments/earnings/transactions").catch(() => null),
        ]);
        if (cancelled) return;
        setStats(s);
        setIncomingRequests((reqs.content || []).filter((r) => r.status === "PENDING"));
        setUpcomingSessions((sess.content || []).filter((x) => ["SCHEDULED", "IN_PROGRESS"].includes(x.status)));
        setEarningsSeries(dailyRevenue(tx?.content || tx || []));
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [authUser?.id]);

  const proProfile = authUser?.professional || {};
  const PRO_USER = {
    name: authUser?.name || "Professional",
    initials: (authUser?.name || "??").split(/\s+/).map(s => s[0]).slice(0, 2).join("").toUpperCase(),
    email: authUser?.email,
    company: proProfile.company || "—",
    designation: proProfile.headline || "—",
    rate: proProfile.hourlyRatePaise || 0,
    rating: proProfile.ratingAvg ? Number(proProfile.ratingAvg) : 0,
    reviewCount: stats?.reviewCount ?? proProfile.reviewCount ?? 0,
    totalSessions: stats?.totalSessions ?? 0,
    thisMonth: stats?.thisMonthSessions ?? upcomingSessions.length,
    // Paise from the API, rupees on screen.
    pendingPayout: Math.round((stats?.pendingPayoutPaise || 0) / 100),
    monthEarnings: Math.round((stats?.thisMonthEarnedPaise || 0) / 100),
    lastMonthEarnings: Math.round((stats?.lastMonthEarnedPaise || 0) / 100),
    responseRate: stats?.responseRatePct,
    completionRate: stats?.completionRatePct,
    available: proProfile.available ?? true,
  };
  const INCOMING_REQUESTS = incomingRequests.map((r) => ({
    id: r.id, from: r.developerName, developerId: r.developerId,
    initials: (r.developerName || "??").split(/\s+/).map(s => s[0]).slice(0, 2).join("").toUpperCase(),
    color: "#d6f33d", domain: r.domain, duration: r.durationMin, message: r.message,
    time: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "—",
  }));
  const UPCOMING_SESSIONS = upcomingSessions.map((s) => ({
    id: s.id, with: s.developerName, initials: (s.developerName || "??").split(/\s+/).map(p => p[0]).slice(0, 2).join("").toUpperCase(),
    color: "#d6f33d", domain: s.domain, duration: s.durationMin, status: s.status?.toLowerCase(),
    date: fmtDateTimeShort(s.scheduledAt),
    // Join lives only while the session window is open: start + duration + grace.
    joinable: s.status === "IN_PROGRESS"
      && (!s.scheduledAt || Date.now() < new Date(s.scheduledAt).getTime() + ((s.durationMin || 45) + JOIN_GRACE_MIN) * 60 * 1000),
  }));

  const [available, setAvailable] = useState(true);
  const [savingAvailability, setSavingAvailability] = useState(false);
  useEffect(() => { setAvailable(PRO_USER.available); }, [proProfile.available]);

  // Persist the toggle — before, it only flipped local state and every
  // reload silently reverted it, so pros could never actually go off the bench.
  const toggleAvailability = async () => {
    const next = !available;
    setAvailable(next);
    setSavingAvailability(true);
    try {
      await api.put("/api/me/profile", { available: next });
      toast.success(next ? "You're live — developers can find and book you." : "You're hidden from search and new bookings.");
    } catch (e) {
      setAvailable(!next);
      toast.error(`Couldn't update availability: ${e.message || "try again"}`);
    } finally {
      setSavingAvailability(false);
    }
  };

  const declineRequest = async (id) => {
    setDecliningId(id);
    try {
      await api.put(`/api/sessions/requests/${id}/reject`);
      toast.info("Request declined.");
      await loadRequests();
    } catch (e) {
      toast.error(`Couldn't decline: ${e.message || "try again"}`);
    } finally {
      setDecliningId(null);
    }
  };

  const monthDelta = PRO_USER.lastMonthEarnings
    ? (((PRO_USER.monthEarnings - PRO_USER.lastMonthEarnings) / PRO_USER.lastMonthEarnings) * 100).toFixed(1)
    : null;

  return (
    <AppShell role="professional" title="Dashboard" subtitle="Your practice operating system">
      <DashboardMarquee role="professional" />
      <VerificationCard />
      {!ready && <DashboardSkeleton role="professional" />}
      {ready && (
      <div className="flex flex-col gap-5">
        {/* Revenue overview */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-3xl bg-[#0a0a0a] p-7 text-[#fafaf7] lg:col-span-8 lg:p-9">
            <div className="absolute -right-32 -top-32 h-80 w-80 rounded-full opacity-30" style={{ background: "radial-gradient(circle, var(--color-brand-lime) 0%, transparent 65%)" }} />
            <div className="relative">
              <MetaTag className="!text-white/55">{MONTH_NAME} earnings</MetaTag>
              <p className="display-xl mt-3 text-[56px] leading-none lg:text-[72px]">₹{PRO_USER.monthEarnings.toLocaleString()}</p>
              <p className="mt-3 text-[13.5px] text-white/65">
                {monthDelta !== null && (
                  <>
                    <span className={cn("inline-flex items-center gap-1", Number(monthDelta) >= 0 ? "text-brand-lime" : "text-white/65")}>
                      <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" style={Number(monthDelta) < 0 ? { transform: "scaleY(-1)" } : undefined}><path d="M2 8l4-4 4 4"/></svg>
                      {Number(monthDelta) >= 0 ? "+" : ""}{monthDelta}%
                    </span>
                    {" "}vs {LAST_MONTH_NAME} ·{" "}
                  </>
                )}
                {PRO_USER.thisMonth} session{PRO_USER.thisMonth === 1 ? "" : "s"} this month
              </p>
              <div className="mt-6 flex items-end justify-between">
                <Bars data={earningsSeries} width={420} height={64} color="var(--color-brand-lime)" />
              </div>
              <div className="mt-6 flex items-center gap-2 text-[12px] text-white/55">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-lime" />
                {earningsSeries.length ? "Daily revenue · last 30 days" : "No paid sessions in the last 30 days yet"}
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-line bg-bg-elevated p-7 lg:col-span-4 lg:p-8 flex flex-col">
            <MetaTag>Pending payout</MetaTag>
            <p className="display mt-3 text-[40px] leading-none">₹{PRO_USER.pendingPayout.toLocaleString()}</p>
            <p className="mt-2 text-[12.5px] text-ink-3">Released after session completion + 24h review window. Razorpay deposits same day.</p>
            <div className="mt-auto pt-6">
              <Link to="/earnings" className="block"><Button size="md" className="w-full">Withdraw to bank →</Button></Link>
              <Link to="/earnings" className="block mt-3 text-center eyebrow text-ink-3 hover:text-ink">Earnings breakdown</Link>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Total sessions" value={PRO_USER.totalSessions} sub="All-time" />
          <StatCard label="This month" value={PRO_USER.thisMonth} sub="scheduled" />
          <StatCard label="Avg rating" value={PRO_USER.rating ? `${PRO_USER.rating}/5` : "—"} sub={`${PRO_USER.reviewCount} review${PRO_USER.reviewCount === 1 ? "" : "s"}`} accent color="var(--color-brand-emerald)" />
          <StatCard
            label="Completion rate"
            value={PRO_USER.completionRate == null ? "—" : `${PRO_USER.completionRate}%`}
            sub={PRO_USER.responseRate == null ? "No requests yet" : `${PRO_USER.responseRate}% response`}
            ring={PRO_USER.completionRate ?? 0}
            accent
            color="var(--color-brand-lime)"
          />
        </section>

        {/* Availability + schedule */}
        <section className="rounded-2xl border border-line bg-bg-elevated p-5 lg:p-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <button
                onClick={toggleAvailability}
                disabled={savingAvailability}
                role="switch"
                aria-checked={available}
                className={cn(
                  "relative h-7 w-14 shrink-0 overflow-hidden rounded-full !p-0 transition-colors duration-280 disabled:opacity-60",
                  available ? "bg-brand-emerald" : "bg-bg-tinted border border-line"
                )}
                aria-label="Toggle availability"
              >
                <span className={cn("absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-280", available ? "translate-x-[30px]" : "translate-x-0.5")} />
              </button>
              <div className="min-w-0">
                <p className="text-[14.5px] font-medium text-ink">{available ? "Available for new sessions" : "Off the bench"}</p>
                <p className="text-[12.5px] text-ink-3">{available ? "You'll appear in search and accept new requests" : "Hidden from search until you toggle back on"}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Incoming requests — the key feature */}
        <Widget
          title={<><span>Interview requests</span> <span className="pill ml-2 bg-danger px-2 py-0.5 font-mono text-[10px] text-white">{INCOMING_REQUESTS.length}</span></>}
          action={<Link to="/requests" className="eyebrow text-ink-3 hover:text-ink">All →</Link>}
          padded={false}
        >
          {INCOMING_REQUESTS.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-ink-3">No pending requests right now.</p>
          ) : (
          <ul className="divide-y divide-line">
            {INCOMING_REQUESTS.map((r) => (
              <li key={r.id} className="px-5 py-4 transition-colors hover:bg-bg-tinted/40 lg:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  <Avatar initials={r.initials} color={r.color} size="lg" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[15px] font-medium text-ink">{r.from}</p>
                      <MetaTag className="text-ink-3">{r.domain}</MetaTag>
                      <MetaTag className="text-ink-3">{r.duration} min</MetaTag>
                      <span className="eyebrow text-ink-4">· {r.time}</span>
                    </div>
                    <p className="mt-2 text-[13.5px] leading-[1.55] text-ink-2">{r.message}</p>
                  </div>
                  <div className="flex shrink-0 gap-2 lg:flex-col">
                    <Link to={`/profile/${r.developerId}`}><Button size="sm" variant="outline" className="w-full">View profile</Button></Link>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="!text-danger hover:!bg-danger/10"
                      disabled={decliningId === r.id}
                      onClick={() => declineRequest(r.id)}
                    >
                      {decliningId === r.id ? "Declining…" : "Decline"}
                    </Button>
                    <Link to="/requests"><Button size="sm" className="w-full">Accept →</Button></Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          )}
        </Widget>

        {/* Upcoming sessions */}
        <Widget title="Upcoming sessions" action={<Link to="/sessions" className="eyebrow text-ink-3 hover:text-ink">All →</Link>} padded={false}>
          {UPCOMING_SESSIONS.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-ink-3">No upcoming sessions — accepted bookings show up here.</p>
          ) : (
          <ul className="divide-y divide-line">
            {UPCOMING_SESSIONS.map((s) => (
              <li key={s.id} className="flex items-center gap-4 px-5 py-4 hover:bg-bg-tinted/40">
                <Avatar initials={s.initials} color={s.color} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-ink">{s.with}</p>
                  <p className="truncate text-[12.5px] text-ink-3">{s.domain} · {s.duration} min</p>
                </div>
                <span className="eyebrow text-ink-2 hidden lg:inline">{s.date}</span>
                <Link to="/sessions">
                  <Button size="sm" variant={s.joinable ? "primary" : "outline"}>
                    {s.joinable ? "Join" : "View"}
                  </Button>
                </Link>
              </li>
            ))}
          </ul>
          )}
        </Widget>
      </div>
      )}
    </AppShell>
  );
};
