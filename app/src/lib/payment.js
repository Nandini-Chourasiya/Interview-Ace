import { api } from "./api";

// Load the Razorpay Checkout script once (live mode only).
let razorpayScriptPromise = null;
const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve(true);
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });
  }
  return razorpayScriptPromise;
};

/**
 * Pay for a professional session end-to-end.
 *   1. Create a payment intent (server computes the amount from the pro's rate).
 *   2. Mock mode → verify immediately with mock signature (no real charge).
 *      Live mode → open Razorpay Checkout, then verify the signature.
 * Resolves with the verified PaymentDto, or throws on failure/cancel.
 */
export async function payForSession(sessionId, { name = "InterviewAce", email } = {}) {
  const intent = await api.post(`/api/payments/sessions/${sessionId}/intent`, {});

  // ── Mock mode: complete instantly with a mock signature the backend accepts ──
  if (!intent.liveMode) {
    return api.post(`/api/payments/${intent.paymentId}/verify`, {
      razorpayOrderId: intent.razorpayOrderId,
      razorpayPaymentId: "mock_pay_" + Date.now(),
      razorpaySignature: "mock_sig_" + Date.now(),
    });
  }

  // ── Live mode: open Razorpay Checkout ──
  const ok = await loadRazorpay();
  if (!ok) throw new Error("Couldn't load the payment gateway. Check your connection.");

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: intent.razorpayKeyId,
      order_id: intent.razorpayOrderId,
      amount: intent.amountPaise,
      currency: intent.currency,
      name: "InterviewAce",
      description: "Mock interview session",
      prefill: { name, email },
      theme: { color: "#178a5a" },
      handler: async (resp) => {
        try {
          const verified = await api.post(`/api/payments/${intent.paymentId}/verify`, {
            razorpayOrderId: resp.razorpay_order_id,
            razorpayPaymentId: resp.razorpay_payment_id,
            razorpaySignature: resp.razorpay_signature,
          });
          resolve(verified);
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => reject(new Error("Payment cancelled.")) },
    });
    rzp.open();
  });
}
