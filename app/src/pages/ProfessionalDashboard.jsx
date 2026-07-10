import { useState, useEffect } from "react";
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

export const ProfessionalDashboard = () => {
  const { user: authUser } = useAuth();
  const ready = useSkeletonGate("dashboard:professional", 550);

  const [stats, setStats] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [upcomingSessions, setUpcomingSessions] = useState([]);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, reqs, sess] = await Promise.all([
          api.get("/api/me/stats").catch(() => null),
          api.get("/api/sessions/requests/incoming?size=10").catch(() => ({ content: [] })),
          api.get("/api/sessions?size=10").catch(() => ({ content: [] })),
        ]);
        if (cancelled) return;
        setStats(s);
        setIncomingRequests((reqs.content || []).filter((r) => r.status === "PENDING"));
        setUpcomingSessions((sess.content || []).filter((x) => ["SCHEDULED", "IN_PROGRESS"].includes(x.status)));
        if (authUser?.id) {
          const reviewsRes = await api.get(`/api/professionals/${authUser.id}/reviews?size=5`).catch(() => ({ content: [] }));
          if (!cancelled) setReviews(reviewsRes.content || []);
        }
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
    totalSessions: proProfile.reviewCount || 0,
    thisMonth: upcomingSessions.length,
    pendingPayout: stats?.totalEarnedPaise || 0,
    monthEarnings: stats?.thisMonthEarnedPaise || 0,
    lastMonthEarnings: 0,
    responseRate: proProfile.responseRatePct || 0,
    completionRate: 95,
    available: proProfile.available ?? true,
  };
  const INCOMING_REQUESTS = incomingRequests.map((r) => ({
    id: r.id, from: r.developerName, initials: (r.developerName || "??").split(/\s+/).map(s => s[0]).slice(0, 2).join("").toUpperCase(),
    color: "#d6f33d", domain: r.domain, duration: r.durationMin, message: r.message,
    time: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "—",
  }));
  const UPCOMING_SESSIONS = upcomingSessions.map((s) => ({
    id: s.id, with: s.developerName, initials: (s.developerName || "??").split(/\s+/).map(p => p[0]).slice(0, 2).join("").toUpperCase(),
    color: "#d6f33d", domain: s.domain, duration: s.durationMin, status: s.status?.toLowerCase(),
    date: s.scheduledAt ? new Date(s.scheduledAt).toLocaleString() : "—", joinable: s.status === "IN_PROGRESS",
  }));
  const REVIEWS = reviews.map((r) => ({
    name: r.raterName || "Anonymous", rating: r.rating, text: r.body || "", time: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "—",
  }));
  const EARNINGS_DATA = [];

  const [available, setAvailable] = useState(true);
  useEffect(() => { setAvailable(PRO_USER.available); }, [proProfile.available]);
  const monthDelta = PRO_USER.lastMonthEarnings
    ? (((PRO_USER.monthEarnings - PRO_USER.lastMonthEarnings) / PRO_USER.lastMonthEarnings) * 100).toFixed(1)
    : "0";

  return (
    <AppShell role="professional" title="Dashboard" subtitle="Your practice operating system">
      <DashboardMarquee role="professional" />
      {authUser?.professional && authUser.professional.verified !== true && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/30 bg-warning/10 px-5 py-4">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-warning)" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 7v5l3 3"/></svg>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-ink">Your profile is pending admin approval</p>
            <p className="text-[12.5px] text-ink-3">Until approved, you're not visible to developers and can't accept session requests. You'll be notified once it's done.</p>
          </div>
        </div>
      )}
      {!ready && <DashboardSkeleton role="professional" />}
      {ready && (
      <div className="flex flex-col gap-5">
        {/* Revenue overview */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-3xl bg-[#0a0a0a] p-7 text-[#fafaf7] lg:col-span-8 lg:p-9">
            <div className="absolute -right-32 -top-32 h-80 w-80 rounded-full opacity-30" style={{ background: "radial-gradient(circle, var(--color-brand-lime) 0%, transparent 65%)" }} />
            <div className="relative">
              <MetaTag className="!text-white/55">May earnings</MetaTag>
              <p className="display-xl mt-3 text-[56px] leading-none lg:text-[72px]">₹{PRO_USER.monthEarnings.toLocaleString()}</p>
              <p className="mt-3 text-[13.5px] text-white/65">
                <span className="inline-flex items-center gap-1 text-brand-lime">
                  <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 8l4-4 4 4"/></svg>
                  +{monthDelta}%
                </span>
                {" "}vs April · {PRO_USER.thisMonth} sessions
              </p>
              <div className="mt-6 flex items-end justify-between">
                <Bars data={EARNINGS_DATA} width={420} height={64} color="var(--color-brand-lime)" />
              </div>
              <div className="mt-6 flex items-center gap-2 text-[12px] text-white/55">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-lime" />
                Daily revenue · last 30 days
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-line bg-bg-elevated p-7 lg:col-span-4 lg:p-8 flex flex-col">
            <MetaTag>Pending payout</MetaTag>
            <p className="display mt-3 text-[40px] leading-none">₹{PRO_USER.pendingPayout.toLocaleString()}</p>
            <p className="mt-2 text-[12.5px] text-ink-3">Released after session completion + 24h review window. Razorpay deposits same day.</p>
            <div className="mt-auto pt-6">
              <Button size="md" className="w-full">Withdraw to bank →</Button>
              <Link to="/earnings" className="block mt-3 text-center eyebrow text-ink-3 hover:text-ink">Earnings breakdown</Link>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Total sessions" value={PRO_USER.totalSessions} sub="All-time" />
          <StatCard label="This month" value={PRO_USER.thisMonth} sub="scheduled" />
          <StatCard label="Avg rating" value={PRO_USER.rating ? `${PRO_USER.rating}/5` : "—"} sub={`${reviews.length || proProfile.reviewCount || 0} review${(reviews.length || proProfile.reviewCount || 0) === 1 ? "" : "s"}`} accent color="var(--color-brand-emerald)" />
          <StatCard label="Completion rate" value={`${PRO_USER.completionRate}%`} sub={`${PRO_USER.responseRate}% response`} ring={PRO_USER.completionRate} accent color="var(--color-brand-lime)" />
        </section>

        {/* Availability + schedule */}
        <section className="rounded-2xl border border-line bg-bg-elevated p-5 lg:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setAvailable((v) => !v)}
                className={cn("pill relative h-7 w-14 transition-colors duration-280", available ? "bg-brand-emerald" : "bg-bg-tinted border border-line")}
                aria-label="Toggle availability"
              >
                <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-280", available ? "translate-x-7" : "translate-x-0.5")} />
              </button>
              <div>
                <p className="text-[14.5px] font-medium text-ink">{available ? "Available for new sessions" : "Off the bench"}</p>
                <p className="text-[12.5px] text-ink-3">{available ? "You'll appear in search and accept new requests" : "Hidden from search until you toggle back on"}</p>
              </div>
            </div>
            <Link to="/schedule" className="eyebrow text-ink-3 hover:text-ink">Edit weekly schedule →</Link>
          </div>
        </section>

        {/* Incoming requests — the key feature */}
        <Widget
          title={<><span>Interview requests</span> <span className="pill ml-2 bg-danger px-2 py-0.5 font-mono text-[10px] text-white">{INCOMING_REQUESTS.length}</span></>}
          action={<MetaTag>Live · Avg response 12 min</MetaTag>}
          padded={false}
        >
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
                    <Button size="sm" variant="outline">View profile</Button>
                    <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10">Decline</Button>
                    <Button size="sm">Accept →</Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Widget>

        {/* Upcoming + Reviews */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Widget className="lg:col-span-7" title="Upcoming sessions" action={<Link to="/sessions" className="eyebrow text-ink-3 hover:text-ink">All →</Link>} padded={false}>
            <ul className="divide-y divide-line">
              {UPCOMING_SESSIONS.map((s) => (
                <li key={s.id} className="flex items-center gap-4 px-5 py-4 hover:bg-bg-tinted/40">
                  <Avatar initials={s.initials} color={s.color} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{s.with}</p>
                    <p className="truncate text-[12.5px] text-ink-3">{s.domain} · {s.duration} min</p>
                  </div>
                  <span className="eyebrow text-ink-2 hidden lg:inline">{s.date}</span>
                  <Button size="sm" variant={s.joinable ? "primary" : "outline"} disabled={!s.joinable}>
                    {s.joinable ? "Join" : "View"}
                  </Button>
                </li>
              ))}
            </ul>
          </Widget>

          <Widget className="lg:col-span-5" title="Recent reviews" action={<MetaTag className="text-success">{PRO_USER.rating} avg</MetaTag>}>
            <ul className="space-y-4">
              {REVIEWS.map((r, i) => (
                <li key={i} className="border-b border-line pb-4 last:border-b-0">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-medium text-ink">{r.name}</p>
                    <div className="flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, j) => (
                        <svg key={j} width="11" height="11" viewBox="0 0 24 24" fill={j < r.rating ? "var(--ink)" : "var(--line)"}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/></svg>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-[1.5] text-ink-2">&ldquo;{r.text}&rdquo;</p>
                  <p className="mt-1.5 eyebrow text-ink-4">{r.time}</p>
                </li>
              ))}
            </ul>
          </Widget>
        </section>
      </div>
      )}
    </AppShell>
  );
};
