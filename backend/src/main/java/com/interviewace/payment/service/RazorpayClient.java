package com.interviewace.payment.service;

import com.interviewace.common.ApiException;
import com.interviewace.payment.config.RazorpayProperties;
import com.razorpay.Order;
import com.razorpay.RazorpayException;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Thin wrapper around the Razorpay Java SDK with a deterministic mock mode
 * when no credentials are configured. Mock orders/payments are clearly
 * prefixed with "mock_" so they never collide with real ones.
 */
@Service
public class RazorpayClient {

    private static final Logger log = LoggerFactory.getLogger(RazorpayClient.class);
    private final RazorpayProperties props;
    private final com.razorpay.RazorpayClient sdk;

    public RazorpayClient(RazorpayProperties props) {
        this.props = props;
        com.razorpay.RazorpayClient client = null;
        if (props.isConfigured()) {
            try {
                client = new com.razorpay.RazorpayClient(props.getKeyId(), props.getKeySecret());
                log.info("Razorpay client initialised");
            } catch (RazorpayException e) {
                log.warn("Razorpay SDK init failed, falling back to mock mode: {}", e.getMessage());
            }
        } else {
            log.info("Razorpay not configured — running in mock payment mode");
        }
        this.sdk = client;
    }

    public boolean isLive() {
        return sdk != null;
    }

    /** Create order. Returns Razorpay order id. */
    public String createOrder(long amountPaise, String receipt) {
        if (sdk == null) {
            return "mock_order_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        }
        try {
            JSONObject body = new JSONObject()
                .put("amount", amountPaise)
                .put("currency", props.getCurrency())
                .put("receipt", receipt)
                .put("payment_capture", 1);
            Order order = sdk.orders.create(body);
            return order.get("id");
        } catch (RazorpayException e) {
            log.error("Razorpay order create failed", e);
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                "Failed to create payment order: " + e.getMessage());
        }
    }

    /**
     * Outcome of a refund request. {@code status} is the provider's own value —
     * "processed" means the money is already on its way back, "pending" means
     * the provider accepted it and will confirm via webhook. Either way the
     * caller treats the refund as in-flight and waits for the webhook.
     */
    public record RefundResult(String refundId, String status) {

        /** Provider already reported failure in the synchronous response. */
        public boolean isFailed() {
            return "failed".equalsIgnoreCase(status);
        }
    }

    /**
     * Refund a captured payment back to its original payment method.
     *
     * @param paymentId   the provider payment id captured at checkout
     * @param amountPaise amount to refund (full amount — partial refunds are not
     *                    a product feature today, but the API takes it explicitly
     *                    so a full refund can never be inferred wrongly)
     * @param notes       small map of context stored against the refund at the
     *                    provider, for reconciliation from their dashboard
     * @throws RefundProviderException if the provider refuses the request
     */
    public RefundResult refund(String paymentId, long amountPaise, java.util.Map<String, String> notes) {
        if (paymentId == null || paymentId.isBlank()) {
            throw new RefundProviderException(
                "This payment has no provider payment id, so it cannot be refunded automatically");
        }
        if (sdk == null) {
            // Mock mode mirrors live behaviour: accepted, confirmed later by a
            // (simulated) webhook — never completed inline.
            return new RefundResult(
                "mock_rfnd_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14), "pending");
        }
        try {
            JSONObject body = new JSONObject()
                .put("amount", amountPaise)
                .put("speed", "normal");
            if (notes != null && !notes.isEmpty()) {
                JSONObject n = new JSONObject();
                notes.forEach(n::put);
                body.put("notes", n);
            }
            com.razorpay.Refund refund = sdk.payments.refund(paymentId, body);
            String id = refund.get("id");
            String status = refund.has("status") ? refund.get("status") : "pending";
            log.info("Razorpay refund {} created for payment {} with status {}", id, paymentId, status);
            return new RefundResult(id, status);
        } catch (RazorpayException e) {
            log.error("Razorpay refund failed for payment {}", paymentId, e);
            throw new RefundProviderException(cleanProviderMessage(e.getMessage()), e);
        }
    }

    /**
     * Re-read a refund from the provider. Used to reconcile a refund whose
     * webhook never arrived, so a stuck PROCESSING row can be resolved without
     * guessing.
     */
    public RefundResult fetchRefund(String paymentId, String refundId) {
        if (sdk == null) {
            return new RefundResult(refundId, "pending");
        }
        try {
            com.razorpay.Refund refund = sdk.payments.fetchRefund(paymentId, refundId);
            return new RefundResult(refund.get("id"),
                refund.has("status") ? refund.get("status") : "pending");
        } catch (RazorpayException e) {
            throw new RefundProviderException(cleanProviderMessage(e.getMessage()), e);
        }
    }

    /**
     * Provider errors arrive as long JSON-ish blobs; keep them short enough to
     * store in refund_failure_reason and readable enough to show an admin.
     */
    private static String cleanProviderMessage(String raw) {
        if (raw == null || raw.isBlank()) return "The payment provider rejected the refund";
        String s = raw.replaceAll("\\s+", " ").trim();
        return s.length() > 400 ? s.substring(0, 400) : s;
    }

    /** Verify Razorpay signature against orderId + paymentId. */
    public boolean verifyPaymentSignature(String orderId, String paymentId, String signature) {
        if (sdk == null) {
            // In mock mode accept any signature that's non-blank and starts with "mock_sig_"
            return signature != null && signature.startsWith("mock_sig_");
        }
        try {
            String payload = orderId + "|" + paymentId;
            String expected = hmacSha256(payload, props.getKeySecret());
            return constantTimeEquals(expected, signature);
        } catch (Exception e) {
            log.warn("Signature verification failed", e);
            return false;
        }
    }

    /** Verify Razorpay webhook signature. */
    public boolean verifyWebhookSignature(String rawBody, String signature) {
        if (props.getWebhookSecret() == null || props.getWebhookSecret().isBlank()) {
            // mock mode: any non-blank signature passes
            return signature != null && !signature.isBlank();
        }
        try {
            String expected = hmacSha256(rawBody, props.getWebhookSecret());
            return constantTimeEquals(expected, signature);
        } catch (Exception e) {
            return false;
        }
    }

    /* ────────── crypto helpers ────────── */

    private static String hmacSha256(String data, String key) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(raw);
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) return false;
        byte[] aa = a.getBytes(StandardCharsets.UTF_8);
        byte[] bb = b.getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(aa, bb);
    }
}
