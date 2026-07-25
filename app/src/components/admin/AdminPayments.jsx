import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";

const rupees = (paise) => (paise == null ? "—" : "₹" + (paise / 100).toLocaleString("en-IN"));
const fmtDT = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
const fmtD = (iso) => (iso ? new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—");
const secs = (s) => (s == null ? "—" : `${Math.floor(s / 60)}m ${s % 60}s`);

const PAYMENT_STATUSES = ["PENDING", "SUCCESS", "FAILED", "REFUND_PENDING", "REFUNDED"];
const REFUND_STATUSES = ["NONE", "REFUND_PENDING", "REFUNDED"];
const SESSION_STATUSES = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "ABANDONED"];
const SORTS = [
  { id: "latest", label: "Latest" },
  { id: "oldest", label: "Oldest" },
  { id: "highest", label: "Highest amount" },
  { id: "lowest", label: "Lowest amount" },
];

const statusPill = (s) =>
  s === "SUCCESS" || s === "COMPLETED" ? "bg-brand-emerald/15 text-brand-emerald"
  : s === "REFUNDED" ? "bg-brand-violet/15 text-brand-violet"
  : s === "REFUND_PENDING" ? "bg-warning/15 text-warning"
  : s === "FAILED" || s === "ABANDONED" || s === "CANCELLED" ? "bg-danger/15 text-danger"
  : "bg-bg-tinted text-ink-3";

const SIZE = 20;

export function AdminPayments() {
  const [f, setF] = useState({ q: "", paymentStatus: "", refundStatus: "", sessionStatus: "", from: "", to: "", sort: "latest" });
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => { if (v) p.set(k, v); });
    p.set("page", page); p.set("size", SIZE);
    try { setData(await api.get(`/api/admin/payments?${p.toString()}`)); }
    catch (e) { toast.error(`Couldn't load payments: ${e.message || "error"}`); setData({ content: [], totalElements: 0 }); }
  }, [f, page]);
  useEffect(() => { load(); }, [load]);

  const openDetail = async (id) => {
    try { setDetail(await api.get(`/api/admin/payments/${id}`)); }
    catch (e) { toast.error(`Couldn't load details: ${e.message || "error"}`); }
  };

  if (detail) {
    return <PaymentDetail detail={detail} onBack={() => { setDetail(null); load(); }} onReload={() => openDetail(detail.paymentId)} />;
  }

  const rows = data?.content || [];
  const total = data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const upd = (patch) => { setPage(0); setF((s) => ({ ...s, ...patch })); };

  return (
    <>
      <h1 className="display mt-8 text-[30px]">Payments &amp; Refunds</h1>
      <p className="mt-1.5 text-[13.5px] text-ink-3">Every professional-interview payment, its attendance, refund eligibility and history.</p>

      {/* Search + filters */}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="eyebrow text-ink-4">Search</label>
          <input value={f.q} onChange={(e) => upd({ q: e.target.value })}
            placeholder="Candidate, professional, payment / booking / session ID"
            className="mt-1 h-9 w-full rounded-lg border border-line bg-bg-elevated px-3 text-[13px] focus:border-line-strong" />
        </div>
        <Select label="Payment" value={f.paymentStatus} onChange={(v) => upd({ paymentStatus: v })} options={PAYMENT_STATUSES} />
        <Select label="Refund" value={f.refundStatus} onChange={(v) => upd({ refundStatus: v })} options={REFUND_STATUSES} />
        <Select label="Session" value={f.sessionStatus} onChange={(v) => upd({ sessionStatus: v })} options={SESSION_STATUSES} />
        <div>
          <label className="eyebrow text-ink-4">From</label>
          <input type="date" value={f.from} onChange={(e) => upd({ from: e.target.value })}
            className="mt-1 h-9 rounded-lg border border-line bg-bg-elevated px-2 text-[13px]" />
        </div>
        <div>
          <label className="eyebrow text-ink-4">To</label>
          <input type="date" value={f.to} onChange={(e) => upd({ to: e.target.value })}
            className="mt-1 h-9 rounded-lg border border-line bg-bg-elevated px-2 text-[13px]" />
        </div>
        <Select label="Sort" value={f.sort} onChange={(v) => upd({ sort: v })} options={SORTS} allowEmpty={false} />
      </div>

      {/* Table */}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-bg-elevated">
        <table className="w-full min-w-[900px] text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left eyebrow text-ink-4">
              <th className="px-4 py-3">Payment</th><th className="px-4 py-3">Booking / Session</th>
              <th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Professional</th>
              <th className="px-4 py-3">Domain</th><th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">When</th><th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Session</th><th className="px-4 py-3">Refund</th><th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={11} className="px-4 py-10 text-center text-ink-3">{data === null ? "Loading…" : "No payments match these filters."}</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.paymentId} className="border-b border-line/60 hover:bg-bg-tinted/40">
                <td className="px-4 py-3 font-mono text-ink-2">#{r.paymentId}<div className="text-ink-4">{r.razorpayPaymentId || "—"}</div></td>
                <td className="px-4 py-3 text-ink-2">B#{r.bookingId ?? "—"}<div className="text-ink-4">S#{r.sessionId ?? "—"}</div></td>
                <td className="px-4 py-3 text-ink">{r.candidateName || "—"}</td>
                <td className="px-4 py-3 text-ink">{r.professionalName || "—"}</td>
                <td className="px-4 py-3 text-ink-2">{r.domain || "—"}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">{rupees(r.amountPaise)}</td>
                <td className="px-4 py-3 text-ink-3">{fmtDT(r.paymentAt)}</td>
                <td className="px-4 py-3"><span className={cn("pill px-2 py-0.5 eyebrow", statusPill(r.paymentStatus))}>{r.paymentStatus}</span></td>
                <td className="px-4 py-3"><span className={cn("pill px-2 py-0.5 eyebrow", statusPill(r.sessionStatus))}>{r.sessionStatus}</span></td>
                <td className="px-4 py-3"><span className={cn("pill px-2 py-0.5 eyebrow", statusPill(r.refundStatus))}>{r.refundStatus}</span></td>
                <td className="px-4 py-3 text-right"><Button variant="outline" size="sm" onClick={() => openDetail(r.paymentId)}>View</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-between text-[12.5px] text-ink-3">
        <span>{total} payment{total === 1 ? "" : "s"}</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 0} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span>Page {page + 1} / {pages}</span>
          <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>
    </>
  );
}

function Select({ label, value, onChange, options, allowEmpty = true }) {
  return (
    <div>
      <label className="eyebrow text-ink-4">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-9 rounded-lg border border-line bg-bg-elevated px-2 text-[13px] focus:border-line-strong">
        {allowEmpty && <option value="">All</option>}
        {options.map((o) => typeof o === "string"
          ? <option key={o} value={o}>{o.replace(/_/g, " ")}</option>
          : <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  );
}

/* ─────────────── Detail view ─────────────── */

function PaymentDetail({ detail: d, onBack, onReload }) {
  const [profile, setProfile] = useState(null);
  const [reveal, setReveal] = useState(null);

  const act = async (fn, msg) => {
    try { await fn(); toast.success(msg); onReload(); }
    catch (e) { toast.error(e.message || "Action failed"); }
  };
  const issueRefund = () => {
    const reason = window.prompt("Reason for issuing this refund:", d.recommendation?.reason || "");
    if (!reason) return;
    act(() => api.post(`/api/admin/payments/${d.paymentId}/refund`, { reason }), "Refund issued.");
  };
  const rejectRefund = () => {
    const reason = window.prompt("Reason for rejecting this refund:");
    if (!reason) return;
    act(() => api.post(`/api/admin/payments/${d.paymentId}/refund/reject`, { reason }), "Refund rejected.");
  };
  const markRefunded = () => act(() => api.put(`/api/admin/refunds/${d.paymentId}/mark-refunded`), "Marked refunded.");
  const doReveal = async () => {
    if (!window.confirm("Reveal the candidate's full refund details? This access is logged for audit.")) return;
    try { setReveal(await api.post(`/api/admin/payments/${d.paymentId}/reveal-refund-details`)); }
    catch (e) { toast.error(e.message || "Reveal failed"); }
  };
  const openProfile = async (userId) => {
    if (!userId) return;
    try { setProfile(await api.get(`/api/admin/users/${userId}`)); }
    catch (e) { toast.error(e.message || "Couldn't load profile"); }
  };

  const rec = d.recommendation || {};
  const refunded = d.refundStatus === "REFUNDED";
  const refundPending = d.refundStatus === "REFUND_PENDING";

  return (
    <>
      <div className="mt-8 flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>← Back</Button>
        <h1 className="display text-[26px]">Payment #{d.paymentId}</h1>
        <span className={cn("pill px-2 py-0.5 eyebrow", statusPill(d.paymentStatus))}>{d.paymentStatus}</span>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card title="Payment">
          <Row k="Payment ID" v={`#${d.paymentId}`} />
          <Row k="Razorpay Payment ID" v={d.razorpayPaymentId || "—"} />
          <Row k="Razorpay Order ID" v={d.razorpayOrderId || "—"} />
          <Row k="Booking ID" v={d.bookingId ? `#${d.bookingId}` : "—"} />
          <Row k="Session ID" v={d.sessionId ? `#${d.sessionId}` : "—"} />
          <Row k="Amount paid" v={rupees(d.amountPaise)} />
          <Row k="Platform fee" v={rupees(d.platformFeePaise)} />
          <Row k="Professional payout" v={rupees(d.professionalPayoutPaise)} />
          <Row k="Payment method" v={d.paymentMethod || "—"} />
          <Row k="Payment time" v={fmtDT(d.paymentAt)} />
        </Card>

        <Card title="Interview">
          <Row k="Date" v={fmtD(d.scheduledAt)} />
          <Row k="Time" v={d.scheduledAt ? new Date(d.scheduledAt).toLocaleTimeString("en-IN", { timeStyle: "short" }) : "—"} />
          <Row k="Duration" v={d.durationMin ? `${d.durationMin} min` : "—"} />
          <Row k="Domain" v={d.domain || "—"} />
          <Row k="Session status" v={<span className={cn("pill px-2 py-0.5 eyebrow", statusPill(d.sessionStatus))}>{d.sessionStatus || "—"}</span>} />
          <Row k="Started" v={fmtDT(d.startedAt)} />
          <Row k="Ended" v={fmtDT(d.endedAt)} />
        </Card>

        <PartyCard title="Candidate" party={d.candidate} onProfile={openProfile} />
        <PartyCard title="Professional" party={d.professional} onProfile={openProfile} />

        <Card title="Attendance">
          <AttendanceBlock label="Candidate" a={d.candidateAttendance} />
          <div className="my-3 border-t border-line" />
          <AttendanceBlock label="Professional" a={d.professionalAttendance} />
        </Card>

        <Card title="Refund">
          <div className={cn("rounded-lg border p-3 text-[13px]", rec.eligible ? "border-brand-emerald/40 bg-brand-emerald/10" : "border-line bg-bg-tinted/50")}>
            <p className="eyebrow" style={{ color: rec.eligible ? "var(--color-brand-emerald)" : undefined }}>
              {rec.eligible ? "Eligible for refund" : "Not eligible"}
            </p>
            <p className="mt-1 text-ink-2">{rec.reason}</p>
            {rec.amountPaise != null && <p className="mt-1 text-ink-3">Refund amount: <span className="font-mono text-ink">{rupees(rec.amountPaise)}</span></p>}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {refunded && <Button size="sm" disabled>Refunded</Button>}
            {refundPending && <>
              <Button size="sm" onClick={markRefunded}>Mark refunded</Button>
              <Button size="sm" variant="outline" onClick={rejectRefund}>Reject refund</Button>
            </>}
            {!refunded && !refundPending && (
              rec.eligible
                ? <Button size="sm" onClick={issueRefund}>Issue refund</Button>
                : <>
                    <Button size="sm" disabled title={rec.reason}>Issue refund</Button>
                    <Button size="sm" variant="outline" onClick={issueRefund}>Override &amp; refund</Button>
                  </>
            )}
          </div>

          <div className="mt-4">
            <p className="eyebrow text-ink-4">Candidate refund destination</p>
            <div className="mt-1.5 text-[13px] text-ink-2">
              <span className="text-ink">{d.candidateRefundDetails?.method || "ORIGINAL"}</span>
              {d.candidateRefundDetails?.upiMasked && <span> · UPI {d.candidateRefundDetails.upiMasked}</span>}
              {d.candidateRefundDetails?.bankAccountMasked && <span> · A/C {d.candidateRefundDetails.bankAccountMasked} · {d.candidateRefundDetails.bankIfsc}</span>}
            </div>
            {reveal ? (
              <div className="mt-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-[12.5px]">
                <p className="eyebrow text-warning">Revealed (audit-logged)</p>
                <p className="mt-1 text-ink-2">Method: {reveal.method}</p>
                {reveal.upiId && <p className="text-ink-2">UPI: <span className="font-mono">{reveal.upiId}</span></p>}
                {reveal.bankAccountNumber && <p className="text-ink-2">A/C: <span className="font-mono">{reveal.bankAccountNumber}</span> · {reveal.bankIfsc} · {reveal.bankAccountHolder}</p>}
              </div>
            ) : (
              <Button size="sm" variant="outline" className="mt-2" onClick={doReveal}>Reveal full details</Button>
            )}
          </div>
        </Card>
      </div>

      {/* Refund history */}
      <Card title="Refund history" className="mt-5">
        {(!d.refundHistory || d.refundHistory.length === 0)
          ? <p className="text-[13px] text-ink-3">No refund activity.</p>
          : <ul className="space-y-2">
              {d.refundHistory.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <span className={cn("pill px-2 py-0.5 eyebrow", statusPill(h.status === "COMPLETED" ? "REFUNDED" : "REFUND_PENDING"))}>{h.status}</span>
                  <span className="font-mono text-ink">{rupees(h.amountPaise)}</span>
                  <span className="text-ink-3">{fmtDT(h.createdAt)}</span>
                  {h.method && <span className="text-ink-3">· {h.method}</span>}
                  {h.reference && <span className="text-ink-4">· ref {h.reference}</span>}
                  {h.adminEmail && <span className="text-ink-4">· by {h.adminEmail}</span>}
                  {h.reason && <span className="text-ink-2">· {h.reason}</span>}
                </li>
              ))}
            </ul>}
      </Card>

      {/* Timeline */}
      <Card title="Payment & session timeline" className="mt-5">
        <ol className="relative ml-1 border-l border-line pl-5">
          {(d.timeline || []).map((e, i) => (
            <li key={i} className="mb-4 last:mb-0">
              <span className={cn("absolute -left-[6px] mt-1 h-3 w-3 rounded-full border-2 border-bg",
                e.status === "Completed" || e.status === "Sent" || e.status === "COMPLETED" ? "bg-brand-emerald"
                : e.status === "Failed" || e.status === "Expired" || e.status === "REJECTED" ? "bg-danger" : "bg-warning")} />
              <p className="eyebrow text-ink-4">{fmtDT(e.at)}</p>
              <p className="text-[13.5px] font-medium text-ink">{e.name}</p>
              <p className="text-[12px] text-ink-3">By: {e.actor}{e.status ? ` · ${e.status}` : ""}</p>
              {e.note && <p className="text-[12px] text-ink-2">{e.note}</p>}
            </li>
          ))}
          {(!d.timeline || d.timeline.length === 0) && <p className="text-[13px] text-ink-3">No events.</p>}
        </ol>
      </Card>

      {profile && <ProfileModal profile={profile} onClose={() => setProfile(null)} />}
    </>
  );
}

function Card({ title, children, className }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-bg-elevated p-5", className)}>
      <p className="eyebrow text-ink-3">{title}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}
function Row({ k, v }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line/50 py-2 last:border-0">
      <span className="text-[12.5px] text-ink-3">{k}</span>
      <span className="text-[13px] font-medium text-ink text-right break-all">{v}</span>
    </div>
  );
}
function PartyCard({ title, party, onProfile }) {
  return (
    <Card title={title}>
      <Row k="Name" v={party?.name || "—"} />
      <Row k="Email" v={party?.email || "—"} />
      <Row k="Phone" v={party?.phone || "—"} />
      <Row k="User ID" v={party?.userId ? `#${party.userId}` : "—"} />
      <Button size="sm" variant="outline" className="mt-3" disabled={!party?.userId} onClick={() => onProfile(party?.userId)}>
        View {title.toLowerCase()} profile
      </Button>
    </Card>
  );
}
function AttendanceBlock({ label, a }) {
  return (
    <div>
      <p className="text-[13px] font-medium text-ink">{label}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px]">
        <span className="text-ink-3">Joined at</span><span className="text-ink text-right">{fmtDT(a?.joinedAt)}</span>
        <span className="text-ink-3">Left at</span><span className="text-ink text-right">{fmtDT(a?.leftAt)}</span>
        <span className="text-ink-3">Attendance</span><span className="text-ink text-right">{a?.attendancePct ?? 0}%</span>
        <span className="text-ink-3">Duration</span><span className="text-ink text-right">{secs(a?.attendanceSec)}</span>
      </div>
    </div>
  );
}
function ProfileModal({ profile, onClose }) {
  return (
    <div className="fixed inset-0 z-[9996] flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div className="w-full max-w-[440px] rounded-2xl border border-line bg-bg-elevated p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="display text-[18px]">{profile.name || profile.email || "Profile"}</p>
          <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
        </div>
        <div className="mt-3 space-y-1.5 text-[13px]">
          {Object.entries(profile).filter(([, v]) => v != null && typeof v !== "object").slice(0, 16).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line/50 py-1.5 last:border-0">
              <span className="text-ink-3">{k}</span><span className="text-ink text-right break-all">{String(v)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
