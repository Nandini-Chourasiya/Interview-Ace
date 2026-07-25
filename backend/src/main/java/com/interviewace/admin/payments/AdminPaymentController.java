package com.interviewace.admin.payments;

import com.interviewace.admin.payments.AdminPaymentDtos.PaymentDetail;
import com.interviewace.admin.payments.AdminPaymentDtos.PaymentRow;
import com.interviewace.payment.dto.RefundDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsRevealDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * Admin Payments &amp; Refunds console. Lists every professional-interview
 * payment with search/filter/sort/pagination, exposes a full payment-detail
 * view (parties, attendance, refund recommendation, history, timeline), and
 * provides manual refund override / reject and an audited refund-details reveal.
 * ADMIN-only.
 */
@RestController
@RequestMapping("/api/admin/payments")
@PreAuthorize("hasRole('ADMIN')")
public class AdminPaymentController {

    private final AdminPaymentService service;

    public AdminPaymentController(AdminPaymentService service) {
        this.service = service;
    }

    @GetMapping
    public Page<PaymentRow> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String paymentStatus,
            @RequestParam(required = false) String refundStatus,
            @RequestParam(required = false) String sessionStatus,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(defaultValue = "latest") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return service.list(q, paymentStatus, refundStatus, sessionStatus,
            parse(from, false), parse(to, true), sort,
            PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100)));
    }

    @GetMapping("/{id}")
    public PaymentDetail detail(@PathVariable Long id) {
        return service.detail(id);
    }

    /**
     * Approve a refund. Takes a structured {@code reasonCode} plus optional free-text
     * {@code notes}; {@code reason} is still accepted for older callers. Audited.
     */
    @PostMapping("/{id}/refund")
    public RefundDto issueRefund(@PathVariable Long id, @RequestBody ReasonRequest body) {
        return service.issueRefund(id, body.effectiveCode(), body.effectiveNotes());
    }

    /**
     * Send an approved refund to the payment provider, returning it to the original
     * payment method. Idempotent by state: a refund already with the provider or
     * already completed is rejected rather than sent twice.
     */
    @PostMapping("/{id}/refund/process")
    public RefundDto processRefund(@PathVariable Long id) {
        return service.processRefund(id);
    }

    /**
     * Switch an approved refund onto the manual path (asks the candidate for a
     * payout destination if we don't already hold one).
     */
    @PostMapping("/{id}/refund/manual-fallback")
    public RefundDto manualFallback(@PathVariable Long id, @RequestBody(required = false) ReasonRequest body) {
        return service.manualFallback(id, body == null ? null : body.reason());
    }

    /** Record that the admin transferred a manual refund by hand. Audited. */
    @PostMapping("/{id}/refund/manual-complete")
    public RefundDto manualComplete(@PathVariable Long id, @RequestBody ManualRefundRequest body) {
        return service.completeManualRefund(id, body.method(), body.utr(), body.notes());
    }

    /** Admin rejects a pending refund. Requires a reason; audited. */
    @PostMapping("/{id}/refund/reject")
    public RefundDto rejectRefund(@PathVariable Long id, @RequestBody ReasonRequest body) {
        return service.rejectRefund(id, body.reason());
    }

    /**
     * Reveal the candidate's full refund destination — AUDITED. Only meaningful
     * once a manual fallback is in play; there is nothing to reveal for refunds
     * that go back to the original payment method.
     */
    @PostMapping("/{id}/reveal-refund-details")
    public RefundDetailsRevealDto revealRefundDetails(@PathVariable Long id) {
        return service.revealCandidateRefundDetails(id);
    }

    /** The structured refund reasons the console offers, for the confirmation dialog. */
    @GetMapping("/refund-reasons")
    public java.util.List<RefundReasonOption> refundReasons() {
        return java.util.Arrays.stream(com.interviewace.payment.domain.RefundReasonCode.values())
            .map(c -> new RefundReasonOption(c.name(), c.label()))
            .toList();
    }

    public record RefundReasonOption(String code, String label) {}

    /**
     * A refund decision. {@code reasonCode} is the structured cause;
     * {@code notes} is the admin's own wording. {@code reason} is the older
     * single-field form and is mapped onto notes with an OTHER code.
     */
    public record ReasonRequest(String reason, String reasonCode, String notes) {

        com.interviewace.payment.domain.RefundReasonCode effectiveCode() {
            return reasonCode == null || reasonCode.isBlank()
                ? com.interviewace.payment.domain.RefundReasonCode.OTHER
                : com.interviewace.payment.domain.RefundReasonCode.parse(reasonCode);
        }

        String effectiveNotes() {
            if (notes != null && !notes.isBlank()) return notes;
            return reason;
        }
    }

    /** Details of a refund the admin transferred outside the platform. */
    public record ManualRefundRequest(String method, String utr, String notes) {}

    /** Parse an ISO instant or a plain yyyy-MM-dd (end-of-day for `to`). */
    private static Instant parse(String s, boolean endOfDay) {
        if (s == null || s.isBlank()) return null;
        try {
            return Instant.parse(s.trim());
        } catch (Exception ignore) {
            try {
                LocalDate d = LocalDate.parse(s.trim());
                return endOfDay ? d.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusMillis(1)
                                : d.atStartOfDay(ZoneOffset.UTC).toInstant();
            } catch (Exception e) {
                return null;
            }
        }
    }
}
