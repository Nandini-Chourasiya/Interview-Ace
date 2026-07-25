package com.interviewace.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.payment.dto.EarningsDto;
import com.interviewace.payment.dto.EarningTxnDto;
import com.interviewace.payment.dto.PaymentDto;
import com.interviewace.payment.dto.PaymentIntentResponse;
import com.interviewace.payment.dto.VerifyPaymentRequest;
import com.interviewace.payment.service.PaymentService;
import com.interviewace.payment.service.RazorpayClient;
import com.interviewace.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(PaymentController.class);

    private final PaymentService payments;
    private final RazorpayClient razorpay;
    private final ObjectMapper mapper = new ObjectMapper();

    public PaymentController(PaymentService payments, RazorpayClient razorpay) {
        this.payments = payments;
        this.razorpay = razorpay;
    }

    /** Developer creates payment intent for a pro session. */
    @PostMapping("/sessions/{sessionId}/intent")
    @PreAuthorize("hasRole('DEVELOPER')")
    public ResponseEntity<PaymentIntentResponse> createIntent(@PathVariable Long sessionId) {
        return ResponseEntity.ok(payments.createIntent(CurrentUser.id(), sessionId));
    }

    /** Verify signature after JS Checkout completes. */
    @PostMapping("/{paymentId}/verify")
    @PreAuthorize("hasRole('DEVELOPER')")
    public ResponseEntity<PaymentDto> verify(@PathVariable Long paymentId,
                                             @Valid @RequestBody VerifyPaymentRequest req) {
        return ResponseEntity.ok(payments.verify(CurrentUser.id(), paymentId, req));
    }

    /** Razorpay webhook (public; verified by signature header). */
    @PostMapping("/webhook")
    public ResponseEntity<Void> webhook(HttpServletRequest request,
                                        @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature)
            throws IOException {
        String rawBody = new String(request.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        if (!razorpay.verifyWebhookSignature(rawBody, signature)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        try {
            JsonNode node = mapper.readTree(rawBody);
            String event = node.path("event").asText("");
            JsonNode payment = node.path("payload").path("payment").path("entity");
            String orderId = payment.path("order_id").asText("");
            String paymentId = payment.path("id").asText("");
            String method = payment.path("method").asText(null); // upi/card/netbanking/wallet

            // Refund events carry their own entity. Razorpay includes the payment
            // entity alongside it only sometimes, so the refund's own payment_id
            // is the reliable link back to our row.
            JsonNode refund = node.path("payload").path("refund").path("entity");
            String refundId = null;
            String refundFailureReason = null;
            if (!refund.isMissingNode()) {
                refundId = refund.path("id").asText(null);
                if (paymentId == null || paymentId.isBlank()) {
                    paymentId = refund.path("payment_id").asText(null);
                }
                JsonNode err = refund.path("error_description");
                refundFailureReason = err.isMissingNode() || err.isNull()
                    ? refund.path("status_reason").asText(null) : err.asText(null);
            }
            payments.handleWebhook(event, orderId, paymentId, method, refundId, refundFailureReason);
            return ResponseEntity.ok().build();
        } catch (Exception e) {
            // A parse failure here means Razorpay's payload shape changed (or a
            // malformed retry) — without this log the resulting payment-state
            // desync would be invisible.
            log.error("Failed to process Razorpay webhook payload: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }

    /** My payment history (developer side). */
    @GetMapping
    public ResponseEntity<Page<PaymentDto>> myPayments(@RequestParam(defaultValue = "0") int page,
                                                       @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(payments.myPayments(CurrentUser.id(), page, size));
    }

    /** Earnings summary (professional side). */
    @GetMapping("/earnings")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public ResponseEntity<EarningsDto> earnings() {
        return ResponseEntity.ok(payments.earnings(CurrentUser.id()));
    }

    /** Enriched earnings transactions (professional side). */
    @GetMapping("/earnings/transactions")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public ResponseEntity<Page<EarningTxnDto>> earningTransactions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(payments.earningTransactions(CurrentUser.id(), page, size));
    }
}
