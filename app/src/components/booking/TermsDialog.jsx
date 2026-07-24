import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";

// Terms shown before payment. These MUST stay in sync with the backend:
//   • Cancellation refund cutoff  → SessionService.CANCEL_REFUND_CUTOFF_MIN (60 min)
//   • Join window                 → SessionService.JOIN_GRACE_MIN (end + 5 min)
//   • Expired → no refund         → endStaleSessions() abandon path
const SECTIONS = [
  {
    title: "Cancellation Policy",
    items: [
      "If you cancel at least 1 hour before the scheduled start time, you receive a 100% refund.",
      "If you cancel less than 1 hour before the scheduled start time, no refund is issued.",
    ],
  },
  {
    title: "Interview Join Window",
    body: "The interview remains joinable only until the scheduled end time + 5 minutes grace.",
    items: [
      "30-minute interview — starts 4:00 PM, ends 4:30 PM, join allowed until 4:35 PM.",
      "60-minute interview — starts 4:00 PM, ends 5:00 PM, join allowed until 5:05 PM.",
    ],
    footer: "After this window the interview is considered expired, joining is no longer allowed, and no refund is available.",
  },
  {
    title: "User Responsibilities",
    body: "You are responsible for:",
    items: [
      "Joining on time.",
      "Keeping your camera and microphone ready.",
      "Using a supported, up-to-date browser.",
      "Ensuring a stable internet connection.",
      "Joining a few minutes before the scheduled interview.",
    ],
  },
  {
    title: "Professional Availability",
    body: "The professional remains available only during the scheduled interview session. Late arrivals beyond the allowed join window are the responsibility of the candidate.",
  },
  {
    title: "Refund Processing",
    body: "Eligible refunds are processed according to the platform's refund workflow. Processing time depends on the payment provider.",
  },
];

/**
 * Terms & Conditions confirmation shown before Razorpay opens. "Continue to
 * Payment" stays disabled until the checkbox is ticked.
 */
export function TermsDialog({ open, onAccept, onCancel, submitting = false }) {
  const [agreed, setAgreed] = useState(false);

  useEffect(() => { if (open) setAgreed(false); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape" && !submitting) onCancel?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel, submitting]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop fixed inset-0 z-[9996] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Terms and Conditions"
    >
      <div className="modal-panel flex max-h-[88vh] w-full max-w-[560px] flex-col rounded-3xl border border-line bg-bg-elevated shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]">
        <div className="px-6 pt-6">
          <h2 className="display text-[22px] leading-[1.15] text-ink">Terms &amp; Conditions</h2>
          <p className="mt-1.5 text-[13px] text-ink-3">Please review these before paying for your interview.</p>
        </div>

        <div className="mt-4 flex-1 space-y-5 overflow-y-auto px-6 pb-2">
          {SECTIONS.map((sec) => (
            <section key={sec.title}>
              <h3 className="eyebrow text-ink">{sec.title}</h3>
              {sec.body && <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-2">{sec.body}</p>}
              {sec.items && (
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-[1.6] text-ink-2">
                  {sec.items.map((it, i) => <li key={i}>{it}</li>)}
                </ul>
              )}
              {sec.footer && <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-3">{sec.footer}</p>}
            </section>
          ))}
        </div>

        <div className="border-t border-line px-6 py-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong accent-[#178a5a]"
            />
            <span className="text-[13.5px] leading-[1.5] text-ink-2">
              I have read and agree to the Terms &amp; Conditions.
            </span>
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={onCancel} disabled={submitting}>Cancel</Button>
            <Button size="md" onClick={onAccept} disabled={!agreed || submitting}>
              {submitting ? "Opening payment…" : "Continue to Payment"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
