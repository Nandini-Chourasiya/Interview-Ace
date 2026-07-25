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

    /** Admin manually issues/overrides a refund. Requires a reason; audited. */
    @PostMapping("/{id}/refund")
    public RefundDto issueRefund(@PathVariable Long id, @RequestBody ReasonRequest body) {
        return service.issueRefund(id, body.reason());
    }

    /** Admin rejects a pending refund. Requires a reason; audited. */
    @PostMapping("/{id}/refund/reject")
    public RefundDto rejectRefund(@PathVariable Long id, @RequestBody ReasonRequest body) {
        return service.rejectRefund(id, body.reason());
    }

    /** Reveal the candidate's full refund destination — AUDITED. */
    @PostMapping("/{id}/reveal-refund-details")
    public RefundDetailsRevealDto revealRefundDetails(@PathVariable Long id) {
        return service.revealCandidateRefundDetails(id);
    }

    public record ReasonRequest(String reason) {}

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
