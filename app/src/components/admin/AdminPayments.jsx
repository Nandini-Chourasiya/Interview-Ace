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

// Fine-grained refund workflow states (provider-agnostic labels — the console
// never names the payment provider, so swapping it needs no UI change).
export const REFUND_STATE_LABEL = {
  NONE: "No refund",
  APPROVED: "Approved",
  PROCESSING: "Processing",
  COMPLETED: "Completed",
  FAILED: "Failed",
  AWAITING_CANDIDATE_DETAILS: "Waiting for candidate",
  MANUAL_PENDING: "Ready for manual transfer",
};

const refundStatePill = (s) =>
  s === "COMPLETED" ? "bg-brand-emerald/15 text-brand-emerald"
  : s === "PROCESSING" ? "bg-brand-violet/15 text-brand-violet"
  : s === "FAILED" ? "bg-danger/15 text-danger"
  : s === "AWAITING_CANDIDATE_DETAILS" || s === "MANUAL_PENDING" ? "bg-warning/15 text-warning"
  : s === "APPROVED" ? "bg-warning/15 text-warning"
  : "bg-bg-tinted text-ink-3";

const MANUAL_METHODS = ["UPI", "NEFT", "IMPS", "BANK_TRANSFER"];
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
                <td className="px-4 py-3">
                  {r.refundState && r.refundState !== "NONE"
                    ? <span className={cn("pill px-2 py-0.5 eyebrow", refundStatePill(r.refundState))}>
                        {REFUND_STATE_LABEL[r.refundState] || r.refundState}
                      </span>
                    : <span className={cn("pill px-2 py-0.5 eyebrow", statusPill(r.refundStatus))}>{r.refundStatus}</span>}
                </td>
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
  const [dialog, setDialog] = useState(null); // "approve" | "process" | "manual" | "fallback" | "reject"
  const [busy, setBusy] = useState(false);

  const act = async (fn, msg) => {
    setBusy(true);
    try { await fn(); toast.success(msg); setDialog(null); onReload(); }
    catch (e) { toast.error(e.message || "Action failed"); }
    finally { setBusy(false); }
  };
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
  const state = d.refundState || "NONE";
  const refunded = state === "COMPLETED";
  const processing = state === "PROCESSING";
  const approved = state === "APPROVED";
  const failed = state === "FAILED";
  const awaitingCandidate = state === "AWAITING_CANDIDATE_DETAILS";
  const manualReady = state === "MANUAL_PENDING";
  const decided = state !== "NONE";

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
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow text-ink-4">Refund status</span>
            <span className={cn("pill px-2 py-0.5 eyebrow", refundStatePill(state))}>
              {REFUND_STATE_LABEL[state] || state}
            </span>
          </div>

          <div className={cn("mt-3 rounded-lg border p-3 text-[13px]", rec.eligible ? "border-brand-emerald/40 bg-brand-emerald/10" : "border-line bg-bg-tinted/50")}>
            <p className="eyebrow" style={{ color: rec.eligible ? "var(--color-brand-emerald)" : undefined }}>
              {rec.eligible ? "Eligible for refund" : "Not eligible"}
            </p>
            <p className="mt-1 text-ink-2">{rec.reason}</p>
            {rec.amountPaise != null && <p className="mt-1 text-ink-3">Refund amount: <span className="font-mono text-ink">{rupees(rec.amountPaise)}</span></p>}
          </div>

          {d.refundReasonCode && (
            <p className="mt-3 text-[12.5px] text-ink-3">
              Reason: <span className="text-ink">{d.refundReasonCode.replace(/_/g, " ").toLowerCase()}</span>
              {d.refundNotes && <span className="text-ink-2"> — {d.refundNotes}</span>}
            </p>
          )}

          {processing && (
            <div className="mt-3 rounded-lg border border-brand-violet/40 bg-brand-violet/10 p-3 text-[12.5px]">
              <p className="eyebrow text-brand-violet">Awaiting confirmation</p>
              <p className="mt-1 text-ink-2">
                The refund has been sent to the payment provider and is not complete until they
                confirm it. No further action is possible until then — this is what prevents the
                candidate being refunded twice.
              </p>
              {d.providerRefundId && <p className="mt-1 font-mono text-ink-3">{d.providerRefundId}</p>}
            </div>
          )}

          {d.refundFailureReason && !refunded && (
            <div className="mt-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-[12.5px]">
              <p className="eyebrow text-danger">Automatic refund failed</p>
              <p className="mt-1 text-ink-2">{d.refundFailureReason}</p>
              <p className="mt-1 text-ink-3">
                {awaitingCandidate
                  ? "The candidate has been asked to provide refund details. They've been emailed and notified in-app."
                  : "The candidate's refund destination is on file — transfer the money and record it below."}
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {refunded && <Button size="sm" disabled>Refunded</Button>}

            {!decided && !refunded && (
              rec.eligible
                ? <Button size="sm" onClick={() => setDialog("approve")}>Approve refund</Button>
                : <>
                    <Button size="sm" disabled title={rec.reason}>Approve refund</Button>
                    <Button size="sm" variant="outline" onClick={() => setDialog("approve")}>Override &amp; approve</Button>
                  </>
            )}

            {processing && <Button size="sm" disabled>Processing…</Button>}

            {(approved || failed || awaitingCandidate || manualReady) && (
              <Button size="sm" onClick={() => setDialog("process")}>
                {failed || awaitingCandidate || manualReady ? "Retry automatic refund" : "Process refund"}
              </Button>
            )}

            {approved && (
              <Button size="sm" variant="outline" onClick={() => setDialog("fallback")}>Refund manually instead</Button>
            )}

            {(failed || awaitingCandidate || manualReady) && (
              <Button size="sm" variant="outline" onClick={() => setDialog("manual")}>Record manual transfer</Button>
            )}

            {decided && !refunded && !processing && (
              <Button size="sm" variant="outline" onClick={() => setDialog("reject")}>Reject refund</Button>
            )}
          </div>

          {/* Payout destination is only relevant on the manual path. Refunds to the
              original payment method need nothing from the candidate at all. */}
          {(failed || awaitingCandidate || manualReady) && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="eyebrow text-ink-4">Candidate refund destination</p>
              {d.candidateHasRefundDestination ? (
                <>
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
                </>
              ) : (
                <p className="mt-1.5 text-[13px] text-ink-3">
                  The candidate hasn&rsquo;t provided one yet. They&rsquo;ve been asked for a UPI ID or
                  bank account — the refund becomes transferable once they submit it.
                </p>
              )}
            </div>
          )}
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

      {dialog === "approve" && (
        <ApproveRefundDialog
          detail={d} busy={busy} onClose={() => setDialog(null)}
          onConfirm={(body) => act(() => api.post(`/api/admin/payments/${d.paymentId}/refund`, body), "Refund approved.")}
        />
      )}
      {dialog === "process" && (
        <ProcessRefundDialog
          detail={d} busy={busy} onClose={() => setDialog(null)}
          onConfirm={() => act(() => api.post(`/api/admin/payments/${d.paymentId}/refund/process`), "Refund sent for processing.")}
        />
      )}
      {dialog === "fallback" && (
        <ReasonDialog
          title="Refund manually instead"
          intro="Skip the automatic refund and transfer the money yourself. The candidate will be asked for a UPI ID or bank account if we don't already hold one."
          confirmLabel="Switch to manual"
          busy={busy} onClose={() => setDialog(null)}
          onConfirm={(reason) => act(() => api.post(`/api/admin/payments/${d.paymentId}/refund/manual-fallback`, { reason }), "Switched to a manual refund.")}
        />
      )}
      {dialog === "manual" && (
        <ManualRefundDialog
          detail={d} busy={busy} onClose={() => setDialog(null)}
          onConfirm={(body) => act(() => api.post(`/api/admin/payments/${d.paymentId}/refund/manual-complete`, body), "Manual refund recorded.")}
        />
      )}
      {dialog === "reject" && (
        <ReasonDialog
          title="Reject this refund"
          intro="The payment stays with the platform and the candidate is told the refund was not approved."
          confirmLabel="Reject refund" danger
          busy={busy} onClose={() => setDialog(null)}
          onConfirm={(reason) => act(() => api.post(`/api/admin/payments/${d.paymentId}/refund/reject`, { reason }), "Refund rejected.")}
        />
      )}
    </>
  );
}

/* ─────────────── refund dialogs ─────────────── */

function Modal({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div className="w-full max-w-[480px] rounded-2xl border border-line bg-bg-elevated p-5" onClick={(e) => e.stopPropagation()}>
        <p className="display text-[18px]">{title}</p>
        {children}
      </div>
    </div>
  );
}

/** Candidate / amount / booking / reason, restated before anything irreversible. */
function RefundSummary({ detail: d, amountPaise }) {
  return (
    <div className="mt-4 rounded-lg border border-line bg-bg-tinted/50 p-3 text-[13px]">
      <Row k="Candidate" v={d.candidate?.name || "—"} />
      <Row k="Refund amount" v={rupees(amountPaise ?? d.amountPaise)} />
      <Row k="Booking" v={d.bookingId ? `#${d.bookingId}` : "—"} />
      <Row k="Session" v={d.sessionId ? `#${d.sessionId}` : "—"} />
    </div>
  );
}

function ApproveRefundDialog({ detail: d, busy, onClose, onConfirm }) {
  const [reasons, setReasons] = useState([]);
  const [reasonCode, setReasonCode] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    api.get("/api/admin/payments/refund-reasons")
      .then((r) => { setReasons(r); setReasonCode((c) => c || r[0]?.code || ""); })
      .catch(() => setReasons([]));
  }, []);

  const needsNotes = reasonCode === "OTHER";
  const canConfirm = reasonCode && (!needsNotes || notes.trim());

  return (
    <Modal title="Approve this refund" onClose={onClose}>
      <p className="mt-2 text-[13px] text-ink-3">
        Approving makes the refund actionable. No money moves until you process it.
      </p>
      <RefundSummary detail={d} amountPaise={d.recommendation?.amountPaise} />

      <div className="mt-4">
        <label className="eyebrow text-ink-4">Reason</label>
        <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}
          className="mt-1 h-9 w-full rounded-lg border border-line bg-bg px-2 text-[13px] focus:border-line-strong">
          {reasons.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
        </select>
      </div>
      <div className="mt-3">
        <label className="eyebrow text-ink-4">Notes {needsNotes ? "(required)" : "(optional)"}</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
          placeholder="Anything a future reviewer would need to understand this decision"
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-[13px] focus:border-line-strong" />
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" disabled={busy || !canConfirm} onClick={() => onConfirm({ reasonCode, notes: notes.trim() })}>
          {busy ? "Approving…" : "Approve refund"}
        </Button>
      </div>
    </Modal>
  );
}

function ProcessRefundDialog({ detail: d, busy, onClose, onConfirm }) {
  return (
    <Modal title="Process this refund" onClose={onClose}>
      <p className="mt-2 text-[13px] text-ink-3">
        The money will be returned to the payment method the candidate originally paid with.
        This cannot be undone.
      </p>
      <RefundSummary detail={d} />
      <div className="mt-3 rounded-lg border border-line bg-bg-tinted/50 p-3 text-[12.5px] text-ink-2">
        <p>
          Reason: <span className="text-ink">
            {(d.refundReasonCode || "—").replace(/_/g, " ").toLowerCase()}
          </span>
        </p>
        {d.refundNotes && <p className="mt-1">{d.refundNotes}</p>}
      </div>
      <p className="mt-3 text-[12.5px] text-ink-3">
        The refund will show as <strong>Processing</strong> until the payment provider confirms it.
      </p>

      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" disabled={busy} onClick={onConfirm}>{busy ? "Processing…" : "Process refund"}</Button>
      </div>
    </Modal>
  );
}

function ManualRefundDialog({ detail: d, busy, onClose, onConfirm }) {
  const [method, setMethod] = useState(MANUAL_METHODS[0]);
  const [utr, setUtr] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <Modal title="Record a manual refund" onClose={onClose}>
      <p className="mt-2 text-[13px] text-ink-3">
        Confirm you have already transferred this money. This marks the refund complete and
        emails the candidate.
      </p>
      <RefundSummary detail={d} />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="eyebrow text-ink-4">Method</label>
          <select value={method} onChange={(e) => setMethod(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-line bg-bg px-2 text-[13px] focus:border-line-strong">
            {MANUAL_METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ")}</option>)}
          </select>
        </div>
        <div>
          <label className="eyebrow text-ink-4">Transaction reference / UTR</label>
          <input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="e.g. 401234567890"
            className="mt-1 h-9 w-full rounded-lg border border-line bg-bg px-3 text-[13px] focus:border-line-strong" />
        </div>
      </div>
      <div className="mt-3">
        <label className="eyebrow text-ink-4">Notes (optional)</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-[13px] focus:border-line-strong" />
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" disabled={busy} onClick={() => onConfirm({ method, utr: utr.trim(), notes: notes.trim() })}>
          {busy ? "Saving…" : "Mark as refunded"}
        </Button>
      </div>
    </Modal>
  );
}

function ReasonDialog({ title, intro, confirmLabel, danger, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mt-2 text-[13px] text-ink-3">{intro}</p>
      <div className="mt-4">
        <label className="eyebrow text-ink-4">Reason</label>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} autoFocus
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-[13px] focus:border-line-strong" />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant={danger ? "outline" : undefined} disabled={busy || !reason.trim()}
          onClick={() => onConfirm(reason.trim())}>
          {busy ? "Working…" : confirmLabel}
        </Button>
      </div>
    </Modal>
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
