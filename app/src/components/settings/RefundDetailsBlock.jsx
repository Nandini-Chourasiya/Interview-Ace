import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";

const rupees = (paise) => (paise == null ? "—" : "₹" + (paise / 100).toLocaleString("en-IN"));
const fmtDT = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : null);

// The candidate-visible journey. Only the steps that actually apply are shown:
// a refund that never failed never mentions the manual path.
const AUTOMATIC_STEPS = ["APPROVED", "PROCESSING", "COMPLETED"];
const MANUAL_STEPS = ["APPROVED", "FAILED", "AWAITING_CANDIDATE_DETAILS", "MANUAL_PENDING", "COMPLETED"];

const STEP_LABEL = {
  APPROVED: "Refund approved",
  PROCESSING: "Refund processing",
  FAILED: "Automatic refund failed",
  AWAITING_CANDIDATE_DETAILS: "Refund details needed",
  MANUAL_PENDING: "Manual refund in progress",
  COMPLETED: "Refund completed",
};

const statePill = (s) =>
  s === "COMPLETED" ? "bg-brand-emerald/15 text-brand-emerald"
  : s === "PROCESSING" ? "bg-brand-violet/15 text-brand-violet"
  : s === "AWAITING_CANDIDATE_DETAILS" ? "bg-danger/15 text-danger"
  : "bg-warning/15 text-warning";

/**
 * A candidate's refunds, and — only when an automatic refund has actually failed
 * — a form to supply a payout destination.
 *
 * Refunds normally go straight back to the original payment method using the
 * payment we already hold, so most people never see the form at all. It is
 * rendered solely on the `actionRequired` signal from the server; there is no
 * standing request for financial details anywhere in the product.
 */
export function RefundDetailsBlock() {
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    api.get("/api/me/refunds").then(setData).catch(() => setData({ required: false, refunds: [] }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const refunds = data?.refunds || [];
  if (!data || refunds.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-bg-elevated p-6">
      <p className="text-[15px] font-medium text-ink">Refunds</p>
      <p className="mt-1 text-[13px] text-ink-3">
        Refunds go back to the payment method you originally paid with. We&rsquo;ll only ask for your
        details if that isn&rsquo;t possible.
      </p>

      <div className="mt-5 space-y-4">
        {refunds.map((r) => <RefundCard key={r.paymentId} refund={r} />)}
      </div>

      {data.required && <RefundDestinationForm onSaved={load} />}
    </div>
  );
}

function RefundCard({ refund: r }) {
  const steps = MANUAL_STEPS.includes(r.state) && !AUTOMATIC_STEPS.includes(r.state)
    ? MANUAL_STEPS
    : AUTOMATIC_STEPS;
  const reachedIdx = steps.indexOf(r.state);

  return (
    <div className={cn("rounded-xl border p-4", r.actionRequired ? "border-danger/40 bg-danger/[0.04]" : "border-line")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[14px] font-medium text-ink">{rupees(r.amountPaise)}</p>
          <p className="text-[12px] text-ink-3">
            Session #{r.sessionId ?? "—"} · Ref <span className="font-mono">{r.reference}</span>
          </p>
        </div>
        <span className={cn("pill px-2 py-0.5 eyebrow", statePill(r.state))}>{r.statusLabel}</span>
      </div>

      {/* Progress trail */}
      <ol className="mt-3 space-y-1.5">
        {steps.map((s, i) => {
          const done = reachedIdx >= 0 && i < reachedIdx;
          const current = s === r.state;
          return (
            <li key={s} className="flex items-center gap-2 text-[12.5px]">
              <span className={cn("h-2 w-2 shrink-0 rounded-full",
                done ? "bg-brand-emerald" : current ? "bg-warning" : "bg-line")} />
              <span className={cn(current ? "font-medium text-ink" : done ? "text-ink-2" : "text-ink-4")}>
                {STEP_LABEL[s]}
              </span>
            </li>
          );
        })}
      </ol>

      {r.failureReason && (
        <p className="mt-3 text-[12.5px] text-ink-2">{r.failureReason} Your refund is safe.</p>
      )}
      {r.completedAt && (
        <p className="mt-2 text-[12px] text-ink-3">Completed {fmtDT(r.completedAt)}</p>
      )}
    </div>
  );
}

const METHODS = [
  { id: "UPI", label: "UPI", desc: "Fastest — usually same day." },
  { id: "BANK", label: "Bank transfer", desc: "Account number and IFSC code." },
];

/** Shown only when a refund is waiting on the candidate. */
function RefundDestinationForm({ onSaved }) {
  const [method, setMethod] = useState("UPI");
  const [upiId, setUpiId] = useState("");
  const [bank, setBank] = useState({ bankAccountHolder: "", bankAccountNumber: "", bankIfsc: "", bankName: "" });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const payload = { method };
      if (method === "UPI") payload.upiId = upiId.trim();
      if (method === "BANK") Object.assign(payload, bank);
      await api.put("/api/me/refund-details", payload);
      setUpiId("");
      setBank({ bankAccountHolder: "", bankAccountNumber: "", bankIfsc: "", bankName: "" });
      toast.success("Refund details saved — we'll send your refund shortly.");
      onSaved();
    } catch (e) {
      toast.error(e.message || "Couldn't save refund details");
    } finally { setSaving(false); }
  };

  return (
    <div className="mt-5 rounded-xl border border-danger/40 bg-danger/[0.04] p-4">
      <p className="text-[14px] font-medium text-ink">Where should we send your refund?</p>
      <p className="mt-1 text-[12.5px] text-ink-2">
        We couldn&rsquo;t return the money to your original payment method. Add a destination and
        we&rsquo;ll transfer it. These details are encrypted and used only for this refund — we will
        never ask you for a password, OTP, card number or PIN.
      </p>

      <div className="mt-4 space-y-2">
        {METHODS.map((m) => (
          <label key={m.id} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3",
            method === m.id ? "border-line-strong bg-bg-tinted/40" : "border-line")}>
            <input type="radio" name="refund-method" checked={method === m.id}
              onChange={() => setMethod(m.id)} className="mt-0.5 accent-[#178a5a]" />
            <span>
              <span className="text-[13.5px] font-medium text-ink">{m.label}</span>
              <span className="block text-[12px] text-ink-3">{m.desc}</span>
            </span>
          </label>
        ))}
      </div>

      {method === "UPI" && (
        <div className="mt-4">
          <label className="eyebrow text-ink-4">UPI ID</label>
          <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@bank"
            className="mt-1 h-10 w-full rounded-lg border border-line bg-bg px-3 text-[14px] focus:border-line-strong" />
        </div>
      )}

      {method === "BANK" && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Account holder name" value={bank.bankAccountHolder} onChange={(v) => setBank((b) => ({ ...b, bankAccountHolder: v }))} />
          <Field label="Account number" value={bank.bankAccountNumber} onChange={(v) => setBank((b) => ({ ...b, bankAccountNumber: v }))} />
          <Field label="IFSC code" value={bank.bankIfsc} onChange={(v) => setBank((b) => ({ ...b, bankIfsc: v.toUpperCase() }))} placeholder="e.g. HDFC0001234" />
          <Field label="Bank name" value={bank.bankName} onChange={(v) => setBank((b) => ({ ...b, bankName: v }))} />
        </div>
      )}

      <Button className="mt-5" size="md" onClick={save} disabled={saving}>
        {saving ? "Saving…" : "Submit refund details"}
      </Button>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <div>
      <label className="eyebrow text-ink-4">{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="mt-1 h-10 w-full rounded-lg border border-line bg-bg px-3 text-[14px] focus:border-line-strong" />
    </div>
  );
}
