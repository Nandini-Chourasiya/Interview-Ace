import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";

const METHODS = [
  { id: "ORIGINAL", label: "Original payment method", desc: "Refunds go back to how you paid." },
  { id: "UPI", label: "UPI", desc: "Refund to a UPI ID." },
  { id: "BANK", label: "Bank transfer", desc: "Refund to a bank account." },
];

/**
 * A user's refund destination. Current values are shown MASKED (the full account
 * number is never returned to the client); to change bank details the user
 * re-enters them. Sensitive values are encrypted at rest on the server.
 */
export function RefundDetailsBlock() {
  const [current, setCurrent] = useState(null);
  const [method, setMethod] = useState("ORIGINAL");
  const [upiId, setUpiId] = useState("");
  const [bank, setBank] = useState({ bankAccountHolder: "", bankAccountNumber: "", bankIfsc: "", bankName: "" });
  const [saving, setSaving] = useState(false);

  const load = () => api.get("/api/me/refund-details").then((d) => { setCurrent(d); setMethod(d?.method || "ORIGINAL"); }).catch(() => setCurrent(null));
  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    try {
      const payload = { method };
      if (method === "UPI") payload.upiId = upiId.trim();
      if (method === "BANK") Object.assign(payload, bank);
      const updated = await api.put("/api/me/refund-details", payload);
      setCurrent(updated);
      setUpiId(""); setBank({ bankAccountHolder: "", bankAccountNumber: "", bankIfsc: "", bankName: "" });
      toast.success("Refund details saved.");
    } catch (e) {
      toast.error(e.message || "Couldn't save refund details");
    } finally { setSaving(false); }
  };

  return (
    <div className="rounded-2xl border border-line bg-bg-elevated p-6">
      <p className="text-[15px] font-medium text-ink">Refund details</p>
      <p className="mt-1 text-[13px] text-ink-3">Where eligible refunds are sent. Your details are stored securely and shown masked.</p>

      {current?.configured && (
        <div className="mt-4 rounded-lg border border-line bg-bg-tinted/50 p-3 text-[13px]">
          <span className="eyebrow text-ink-4">Current</span>
          <p className="mt-1 text-ink-2">
            <span className="text-ink">{current.method}</span>
            {current.upiMasked && <span> · UPI {current.upiMasked}</span>}
            {current.bankAccountMasked && <span> · A/C {current.bankAccountMasked} · {current.bankIfsc} · {current.bankName}</span>}
          </p>
        </div>
      )}

      <div className="mt-5 space-y-2">
        {METHODS.map((m) => (
          <label key={m.id} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3", method === m.id ? "border-line-strong bg-bg-tinted/40" : "border-line")}>
            <input type="radio" name="refund-method" checked={method === m.id} onChange={() => setMethod(m.id)} className="mt-0.5 accent-[#178a5a]" />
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
          <Field label="Account number" value={bank.bankAccountNumber} onChange={(v) => setBank((b) => ({ ...b, bankAccountNumber: v }))} placeholder={current?.bankAccountMasked || ""} />
          <Field label="IFSC code" value={bank.bankIfsc} onChange={(v) => setBank((b) => ({ ...b, bankIfsc: v.toUpperCase() }))} placeholder="e.g. HDFC0001234" />
          <Field label="Bank name" value={bank.bankName} onChange={(v) => setBank((b) => ({ ...b, bankName: v }))} />
        </div>
      )}

      <Button className="mt-5" size="md" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save refund details"}</Button>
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
