import { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
import { useRole } from "@/hooks/useRole";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "@/components/ui/Toast";
import { TermsDialog } from "@/components/booking/TermsDialog";
import { fmtDateTimeShort } from "@/lib/datetime";

const TABS = ["Upcoming", "Past", "Cancelled"];

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676", "#15163b"];
// Accepts numeric ids and opaque string codes (GD room codes) alike.
const colorFor = (id) => {
  const n = Number(id);
  const key = Number.isFinite(n) ? n
    : String(id ?? "").split("").reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return COLORS[key % COLORS.length];
};
const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};
// Full date incl. year — omitting the year hid the corrupted-year booking bug.
const fmtDate = (iso) => fmtDateTimeShort(iso);

// Minutes a professional session stays joinable past scheduled start + booked
// duration. Mirrors the backend SessionService.JOIN_GRACE_MIN — keep in sync.
const JOIN_GRACE_MIN = 5;

const TYPE_LABEL = { AI: "AI mock", STRANGER: "Peer mock", PROFESSIONAL: "1:1 session", GD: "Group discussion" };
const STATUS_LABEL = {
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  abandoned: "Expired",
  pending: "Pending",
  rejected: "Declined",
  expired: "Expired",
  accepted: "Accepted",
};

export const Sessions = () => {
  const role = useRole();
  const { user } = useAuth();
  const [tab, setTab] = useState(0);
  const [sessions, setSessions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [gdHistory, setGdHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewFor, setReviewFor] = useState(null); // rawId of session being reviewed
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewedIds, setReviewedIds] = useState(() => new Set());
  // { sessionId: ReviewDto[] } for completed professional sessions — tells us
  // who already reviewed, and carries the pro's feedback shown to the dev.
  const [sessionReviews, setSessionReviews] = useState({});

  // Everything on this page comes from the database, with a poll so booking
  // decisions and session-state changes show up without a manual refresh.
  const load = useCallback(async () => {
    if (!user) return;
    const isPro = role === "professional";
    const [sesRes, reqRes, gdRes] = await Promise.allSettled([
      api.get("/api/sessions?page=0&size=50"),
      api.get(`/api/sessions/requests/${isPro ? "incoming" : "outgoing"}?page=0&size=50`),
      // GD rooms live in their own tables — without this the page silently
      // omitted the user's group-discussion history.
      isPro ? Promise.resolve([]) : api.get("/api/gd/my-history"),
    ]);
    if (sesRes.status === "rejected" && reqRes.status === "rejected") {
      throw new Error(sesRes.reason?.message || "Couldn't load sessions.");
    }

    const sesContent = sesRes.status === "fulfilled" ? (sesRes.value.content || []) : [];
    setSessions(sesContent.map((s) => {
      const iAmDev = s.developerId === user.id;
      let name, cId, avatar;
      if (s.sessionType === "AI") {
        name = "AI Interviewer"; cId = 0; avatar = null;
      } else if (s.sessionType === "STRANGER") {
        name = iAmDev ? s.strangerOpponentName : s.developerName;
        cId = iAmDev ? s.strangerOpponentId : s.developerId;
        avatar = iAmDev ? s.strangerOpponentAvatarUrl : s.developerAvatarUrl;
      } else {
        name = iAmDev ? s.professionalName : s.developerName;
        cId = iAmDev ? s.professionalId : s.developerId;
        avatar = iAmDev ? s.professionalAvatarUrl : s.developerAvatarUrl;
      }
      const when = s.scheduledAt || s.startedAt || s.endedAt;
      // Professional-session time windows (mirrored server-side):
      //  - payment closes 5 min before the scheduled start (then auto-cancel)
      //  - joining closes at start + duration + 10 min for BOTH participants
      const startMs = s.scheduledAt ? new Date(s.scheduledAt).getTime() : null;
      const payDeadlineMs = startMs != null ? startMs - 5 * 60 * 1000 : null;
      const joinClosesMs = startMs != null ? startMs + ((s.durationMin || 45) + JOIN_GRACE_MIN) * 60 * 1000 : null;
      const payWindowOpen = payDeadlineMs == null || Date.now() < payDeadlineMs;
      const joinWindowOpen = s.sessionType !== "PROFESSIONAL" || joinClosesMs == null || Date.now() < joinClosesMs;
      const unpaid = s.sessionType === "PROFESSIONAL" && iAmDev && s.paymentStatus === "PENDING";
      return {
        kind: "session",
        key: `s${s.id}`,
        rawId: s.id,
        type: s.sessionType,
        with: name || "—",
        initials: initialsOf(name),
        avatarUrl: avatar,
        color: colorFor(cId),
        domain: s.domain || "Mock",
        when,
        date: fmtDate(when),
        endedAt: s.endedAt,
        duration: s.durationMin || 45,
        status: (s.status || "SCHEDULED").toLowerCase(),
        sessionType: s.sessionType,
        paymentStatus: s.paymentStatus,            // NONE | PENDING | PAID
        amountPaise: s.amountPaise,
        payDeadlineMs,
        // A professional session needs payment before it's joinable — and only
        // while the payment window is still open.
        needsPayment: unpaid && payWindowOpen,
        payWindowClosed: unpaid && !payWindowOpen,
        joinable: (s.sessionType !== "PROFESSIONAL" || s.paymentStatus === "PAID") &&
          joinWindowOpen &&
          (s.status === "IN_PROGRESS" ||
          (s.status === "SCHEDULED" && s.scheduledAt && new Date(s.scheduledAt) <= new Date(Date.now() + 30 * 60 * 1000))),
      };
    }));

    // Reviews for completed peer-reviewable sessions (professional and
    // stranger-match): who already rated, plus the feedback each side received.
    // Best-effort — a stale backend without the endpoint just leaves the map empty.
    const reviewableIds = sesContent
      .filter((s) => ["PROFESSIONAL", "STRANGER"].includes(s.sessionType)
        && (s.status || "").toUpperCase() === "COMPLETED")
      .map((s) => s.id);
    if (reviewableIds.length) {
      const pairs = await Promise.allSettled(
        reviewableIds.map((id) => api.get(`/api/sessions/${id}/review`).then((list) => [id, list]))
      );
      const map = {};
      for (const p of pairs) {
        if (p.status === "fulfilled" && Array.isArray(p.value[1])) map[p.value[0]] = p.value[1];
      }
      setSessionReviews(map);
    }

    const gdContent = gdRes.status === "fulfilled" ? (gdRes.value || []) : [];
    setGdHistory(gdContent.map((g) => {
      const when = g.joinedAt;
      const endedAt = g.leftAt || g.endedAt;
      return {
        kind: "gd",
        key: `g${g.roomCode}-${g.joinedAt}`,
        rawId: g.roomCode,
        type: "GD",
        with: g.topic || "Group discussion",
        initials: "GD",
        avatarUrl: null,
        color: colorFor(g.roomCode),
        domain: g.category || "General",
        when,
        date: fmtDate(when),
        endedAt,
        duration: 20,
        status: g.stillIn ? "in_progress" : "completed",
        joinable: g.stillIn,
        xpEarned: g.xpEarned,
      };
    }));

    const reqContent = reqRes.status === "fulfilled" ? (reqRes.value.content || []) : [];
    setRequests(reqContent.map((r) => {
      const name = isPro ? r.developerName : r.professionalName;
      const cId = isPro ? r.developerId : r.professionalId;
      const avatar = isPro ? r.developerAvatarUrl : r.professionalAvatarUrl;
      const when = r.chosenSlot || r.createdAt;
      return {
        kind: "request",
        key: `r${r.id}`,
        rawId: r.id,
        type: "PROFESSIONAL",
        with: name || "—",
        initials: initialsOf(name),
        avatarUrl: avatar,
        color: colorFor(cId),
        domain: r.domain || "Mock",
        when,
        date: fmtDate(when),
        duration: r.durationMin || 45,
        status: (r.status || "PENDING").toLowerCase(),
        message: r.message,
        decidedAt: r.decidedAt,
      };
    }));
  }, [user, role]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        await load();
        if (!cancelled) setError(null);
      } catch (e) {
        if (!cancelled) setError(e.message || "Couldn't load sessions.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    // Status sync: poll so accepted/rejected/cancelled/completed states appear
    // without a manual refresh.
    const id = setInterval(() => { load().then(() => setError(null)).catch(() => {}); }, 10_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [load, reloadKey]);

  // ── Tab partitions ───────────────────────────────────────────────────────────
  const upcoming = useMemo(() => {
    const items = [
      // Pending booking requests appear the moment they're sent.
      ...requests.filter((r) => r.status === "pending"),
      ...sessions.filter((s) => ["scheduled", "in_progress"].includes(s.status)),
      ...gdHistory.filter((g) => g.status === "in_progress"),
    ];
    // Soonest first; items without a time go last. Cap at 10.
    return items.sort((a, b) => new Date(a.when || 8.64e15) - new Date(b.when || 8.64e15)).slice(0, 10);
  }, [requests, sessions, gdHistory]);

  const past = useMemo(
    () => [
      ...sessions.filter((s) => s.status === "completed"),
      ...gdHistory.filter((g) => g.status === "completed"),
    ].sort((a, b) => new Date(b.endedAt || b.when || 0) - new Date(a.endedAt || a.when || 0)).slice(0, 30),
    [sessions, gdHistory]
  );

  const cancelled = useMemo(() => {
    const items = [
      ...sessions.filter((s) => ["cancelled", "abandoned"].includes(s.status)),
      ...requests.filter((r) => ["rejected", "cancelled", "expired"].includes(r.status)),
    ];
    return items.sort((a, b) => new Date(b.decidedAt || b.when || 0) - new Date(a.decidedAt || a.when || 0)).slice(0, 30);
  }, [sessions, requests]);

  const cancelReason = (item) => {
    if (item.kind === "request") {
      if (item.status === "rejected") return "Declined by the professional";
      if (item.status === "cancelled") return role === "professional" ? "Cancelled by the developer" : "Cancelled by you";
      if (item.status === "expired") return "Request expired";
    }
    if (item.status === "abandoned") return "Expired — never started";
    return "Cancelled";
  };

  // ── Actions ──────────────────────────────────────────────────────────────────
  const cancelRequest = async (id) => {
    try {
      await api.del(`/api/sessions/requests/${id}`);
      toast.info("Booking request cancelled.");
      load().catch(() => {});
    } catch (e) {
      toast.error(`Couldn't cancel: ${e.message || "try again"}`);
    }
  };

  const [payingId, setPayingId] = useState(null);
  const [termsFor, setTermsFor] = useState(null); // session awaiting T&C acceptance

  // Clicking Pay opens the Terms & Conditions gate first — payment only proceeds
  // after the user accepts.
  const pay = (s) => setTermsFor(s);

  const doPay = async (s) => {
    setPayingId(s.rawId);
    try {
      const { payForSession } = await import("@/lib/payment");
      await payForSession(s.rawId, { name: user?.name, email: user?.email });
      toast.success("Payment successful — your session is confirmed.");
      await load();
    } catch (e) {
      if ((e.message || "").includes("cancelled")) toast.info("Payment cancelled.");
      else toast.error(`Payment failed: ${e.message || "try again"}`);
    } finally {
      setPayingId(null);
    }
  };

  const acceptTermsAndPay = async () => {
    const s = termsFor;
    setTermsFor(null);
    if (s) await doPay(s);
  };

  // Cancel a scheduled (professional) session. Refund follows the booking terms:
  // 100% only if cancelled at least 1 hour before the start; later = no refund.
  const [cancellingId, setCancellingId] = useState(null);
  const cancelSession = async (s) => {
    if (!window.confirm("Cancel this session? A 100% refund applies only if you cancel at least 1 hour before the start time — later cancellations are non-refundable.")) return;
    setCancellingId(s.rawId);
    try {
      await api.put(`/api/sessions/${s.rawId}/cancel`);
      toast.info("Session cancelled.");
      await load();
    } catch (e) {
      toast.error(`Couldn't cancel: ${e.message || "try again"}`);
    } finally {
      setCancellingId(null);
    }
  };

  // Dispute a completed professional session (48h window, enforced server-side).
  // The payout goes on hold until an admin reviews it.
  const [disputedIds, setDisputedIds] = useState(() => new Set());
  const disputeSession = async (s) => {
    const reason = window.prompt("What went wrong? (this pauses the professional's payout while we review)");
    if (reason === null) return;
    try {
      await api.post(`/api/sessions/${s.rawId}/dispute`, { reason: reason.trim() || null });
      setDisputedIds((prev) => new Set([...prev, s.rawId]));
      toast.info("Dispute raised — the payout is on hold while we review.");
    } catch (e) {
      toast.error(`Couldn't raise a dispute: ${e.message || "try again"}`);
    }
  };

  // General issue report (any participant) → admin dispute-resolution queue.
  // Distinct from the developer's payout dispute above, which holds the payout.
  const [reportedIds, setReportedIds] = useState(() => new Set());
  const reportIssue = async (s) => {
    const reason = window.prompt("Describe the issue (at least 10 characters) — an admin will review it:");
    if (reason === null) return;
    if (reason.trim().length < 10) { toast.error("Please add a bit more detail (10+ characters)."); return; }
    try {
      await api.post("/api/disputes", { sessionId: s.rawId, reason: reason.trim() });
      setReportedIds((prev) => new Set([...prev, s.rawId]));
      toast.success("Issue reported — an admin will review it.");
    } catch (e) {
      toast.error(e.message || "Couldn't report the issue.");
    }
  };

  const submitReview = async () => {
    try {
      await api.post(`/api/sessions/${reviewFor}/review`, { rating: reviewRating, body: reviewBody.trim() || null });
      setReviewedIds((s) => new Set([...s, reviewFor]));
      setReviewFor(null); setReviewBody(""); setReviewRating(5);
      toast.info("Review submitted — thank you!");
    } catch (e) {
      toast.error(`Couldn't submit review: ${e.message || "try again"}`);
    }
  };

  // ── Shared bits ──────────────────────────────────────────────────────────────
  const statusTone = (st) =>
    st === "in_progress" ? "text-brand-emerald" :
    st === "pending" ? "text-warning" :
    st === "completed" ? "text-ink-2" :
    ["cancelled", "rejected", "abandoned", "expired"].includes(st) ? "text-danger" : "text-success";

  const Row = ({ item, children, danger }) => (
    <li className={cn(
      "flex flex-wrap items-center gap-4 rounded-2xl p-5",
      danger ? "border-l-4 border-danger bg-danger/[0.04]" : "border border-line bg-bg-elevated"
    )}>
      <Avatar initials={item.initials} src={item.avatarUrl} color={item.color} size="md" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-medium text-ink">
          {item.with} · <span className="text-ink-3">{item.domain}</span>
          <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[10.5px] text-ink-3 align-middle">{TYPE_LABEL[item.type] || item.type}</span>
        </p>
        <p className="text-[12.5px] text-ink-3">{item.date} · {item.duration} min</p>
      </div>
      {children}
    </li>
  );

  const EmptyState = ({ text, sub }) => (
    <div className="rounded-2xl border border-dashed border-line p-10 text-center">
      <p className="text-[14.5px] font-medium text-ink">{text}</p>
      {sub && <p className="mt-1 text-[12.5px] text-ink-3">{sub}</p>}
    </div>
  );

  const Skeleton = () => (
    <ul className="space-y-3">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-center gap-4 rounded-2xl border border-line bg-bg-elevated p-5">
          <div className="h-10 w-10 rounded-full bg-bg-tinted" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/3 rounded bg-bg-tinted" />
            <div className="h-3 w-1/4 rounded bg-bg-tinted" />
          </div>
          <div className="h-8 w-20 rounded-xl bg-bg-tinted" />
        </li>
      ))}
    </ul>
  );

  return (
    <AppShell title="My sessions" subtitle={role === "professional" ? "Sessions you're running for developers." : "Your booked, completed and cancelled sessions."}>
      <nav className="mb-8 flex gap-1 border-b border-line">
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)} className={cn("eyebrow whitespace-nowrap px-4 py-3 transition-colors", tab === i ? "text-ink border-b-2 border-ink -mb-px" : "text-ink-3 hover:text-ink")}>
            {t} {!loading && <span className="ml-1 text-ink-4">{[upcoming, past, cancelled][i].length}</span>}
          </button>
        ))}
      </nav>

      {loading && <Skeleton />}

      {!loading && error && (
        <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center">
          <p className="text-[15px] font-medium text-ink">Couldn&rsquo;t load your sessions</p>
          <p className="mt-1 text-[13px] text-ink-3">{error}</p>
          <Button size="sm" className="mt-5" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </div>
      )}

      {/* ── Upcoming ── */}
      {!loading && !error && tab === 0 && (
        upcoming.length === 0 ? (
          <EmptyState text="No sessions found." sub="Book a professional or start a peer mock — it will show up here instantly." />
        ) : (
          <ul className="space-y-3">
            {upcoming.map((s) => (
              <Row key={s.key} item={s}>
                <MetaTag variant="filled" className={s.needsPayment ? "text-warning" : s.payWindowClosed ? "text-danger" : statusTone(s.status)}>
                  {s.needsPayment ? "Payment due" : s.payWindowClosed ? "Payment window closed" : (STATUS_LABEL[s.status] || s.status)}
                </MetaTag>
                <div className="flex gap-2">
                  {s.kind === "request" && role !== "professional" && (
                    <Button size="sm" variant="outline" onClick={() => cancelRequest(s.rawId)}>Cancel request</Button>
                  )}
                  {s.kind === "request" && role === "professional" && (
                    <Link to="/requests"><Button size="sm" variant="outline">Respond →</Button></Link>
                  )}
                  {s.kind === "session" && s.needsPayment && (
                    <div className="flex flex-col items-end gap-1">
                      <Button size="sm" disabled={payingId === s.rawId} onClick={() => pay(s)}>
                        {payingId === s.rawId ? "Processing…" : `Pay ₹${Math.round((s.amountPaise || 0) / 100).toLocaleString()} →`}
                      </Button>
                      {s.payDeadlineMs && (
                        <span className="text-[11px] text-warning">
                          Pay before {new Date(s.payDeadlineMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} or the session is cancelled
                        </span>
                      )}
                    </div>
                  )}
                  {s.kind === "session" && s.payWindowClosed && (
                    <span className="self-center text-[11px] text-danger">
                      Unpaid past the deadline — this session will be cancelled automatically
                    </span>
                  )}
                  {s.kind === "session" && s.joinable && (
                    <Link
                      to={s.sessionType === "AI" ? `/interview/ai/room/${s.rawId}` : `/interview/room/${s.rawId}`}
                      state={{ sessionId: s.rawId }}
                    ><Button size="sm">Join →</Button></Link>
                  )}
                  {s.kind === "session" && s.sessionType === "PROFESSIONAL" && s.status === "scheduled" && (
                    <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10"
                      disabled={cancellingId === s.rawId} onClick={() => cancelSession(s)}>
                      {cancellingId === s.rawId ? "…" : "Cancel"}
                    </Button>
                  )}
                  {s.kind === "gd" && s.joinable && (
                    <Link to={`/gd/room/${s.rawId}`}><Button size="sm">Rejoin →</Button></Link>
                  )}
                </div>
              </Row>
            ))}
          </ul>
        )
      )}

      {/* ── Past ── */}
      {!loading && !error && tab === 1 && (
        <>
          {past.length === 0 ? (
            <EmptyState text="No sessions found." sub="Completed sessions will appear here." />
          ) : (
            <ul className="space-y-3">
              {past.map((s) => (
                <Row key={s.key} item={s}>
                  <MetaTag variant="filled" className="text-ink-2">Completed {s.endedAt ? fmtDate(s.endedAt) : ""}</MetaTag>
                  <div className="flex gap-2">
                    {s.type === "AI" && (
                      <Link to={`/interview/ai/report/${s.rawId}`}><Button size="sm" variant="outline">View report →</Button></Link>
                    )}
                    {s.type === "GD" && s.xpEarned > 0 && (
                      <MetaTag className="text-success">+{s.xpEarned} XP</MetaTag>
                    )}
                    {(() => {
                      // Professional and stranger-match sessions are peer-reviewable.
                      if (s.type !== "PROFESSIONAL" && s.type !== "STRANGER") return null;
                      // Server truth + optimistic local set: did *I* already review?
                      const mine = (sessionReviews[s.rawId] || []).some((r) => r.raterId === user?.id) || reviewedIds.has(s.rawId);
                      return mine ? (
                        <MetaTag className="text-success">Reviewed ✓</MetaTag>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => { setReviewFor(s.rawId); setReviewRating(5); setReviewBody(""); }}>
                          {role === "professional" && s.type === "PROFESSIONAL" ? "Rate & give feedback" : "Rate & review"}
                        </Button>
                      );
                    })()}
                    {s.type === "PROFESSIONAL" && role !== "professional" && !disputedIds.has(s.rawId) && (
                      <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" onClick={() => disputeSession(s)}>
                        Report issue
                      </Button>
                    )}
                    {s.type === "PROFESSIONAL" && disputedIds.has(s.rawId) && (
                      <MetaTag className="text-warning">Under review</MetaTag>
                    )}
                    {((role === "professional" && s.type === "PROFESSIONAL") || s.type === "STRANGER") && (
                      reportedIds.has(s.rawId) ? (
                        <MetaTag className="text-warning">Reported</MetaTag>
                      ) : (
                        <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" onClick={() => reportIssue(s)}>
                          Flag an issue
                        </Button>
                      )
                    )}
                  </div>
                  {/* Feedback the other participant left about ME — how the
                      developer reads the pro's suggestions, and how stranger
                      peers read each other's. */}
                  {(s.type === "PROFESSIONAL" || s.type === "STRANGER") && (sessionReviews[s.rawId] || [])
                    .filter((r) => r.rateeId === user?.id)
                    .map((r) => (
                      <div key={r.id} className="w-full rounded-xl border border-line bg-bg-tinted/40 p-4">
                        <p className="eyebrow text-ink-3">
                          {role === "professional" && s.type === "PROFESSIONAL" ? "Review from developer" : `Feedback from ${r.raterName || "your peer"}`}
                          <span className="ml-2 text-warning">{"★".repeat(r.rating || 0)}</span>
                          <span className="ml-1 text-ink-2">{r.rating}/5</span>
                        </p>
                        {r.body && <p className="mt-2 text-[13px] leading-[1.55] text-ink-2">{r.body}</p>}
                      </div>
                    ))}
                </Row>
              ))}
            </ul>
          )}

        </>
      )}

      {/* ── Cancelled ── */}
      {!loading && !error && tab === 2 && (
        cancelled.length === 0 ? (
          <EmptyState text="No sessions found." sub="Cancelled, declined and expired sessions will appear here." />
        ) : (
          <ul className="space-y-3">
            {cancelled.map((s) => (
              <Row key={s.key} item={s} danger>
                <div className="text-right">
                  <MetaTag variant="filled" className="text-danger">{STATUS_LABEL[s.status] || s.status}</MetaTag>
                  <p className="mt-1 text-[12px] text-ink-3">{cancelReason(s)}</p>
                </div>
              </Row>
            ))}
          </ul>
        )
      )}

      {/* Review form — a centered modal so it's always visible on click,
          instead of an inline block at the bottom of a long list. */}
      {reviewFor != null && (
        <div
          onClick={() => setReviewFor(null)}
          className="modal-backdrop fixed inset-0 z-[9996] flex items-center justify-center bg-black/55 p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-panel w-full max-w-[480px] rounded-2xl border border-line bg-bg-elevated p-6 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]"
          >
            <p className="eyebrow text-ink-3 mb-3">
              {role === "professional" ? "Rate this session & leave suggestions for the developer" : "Rate this session"}
            </p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setReviewRating(n)} className={cn("text-[22px] transition-colors", n <= reviewRating ? "text-warning" : "text-ink-4 hover:text-ink-2")} aria-label={`${n} star`}>★</button>
              ))}
              <span className="ml-2 text-[13px] text-ink-2">{reviewRating}/5</span>
            </div>
            <textarea
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              maxLength={2000}
              placeholder={role === "professional"
                ? "Suggestions for the developer — what went well, what should they work on next? (they'll see this and get it by email)"
                : "What went well? What could be better? (optional)"}
              className="mt-4 w-full rounded-xl border border-line bg-bg p-3 text-[13.5px] text-ink focus:outline-none focus:border-line-strong"
              rows={4}
              autoFocus
            />
            <div className="mt-4 flex gap-2">
              <Button size="sm" onClick={submitReview}>Submit review</Button>
              <Button size="sm" variant="ghost" onClick={() => setReviewFor(null)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}

      <TermsDialog
        open={!!termsFor}
        submitting={!!termsFor && payingId === termsFor.rawId}
        onCancel={() => setTermsFor(null)}
        onAccept={acceptTermsAndPay}
      />
    </AppShell>
  );
};
