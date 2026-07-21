package com.interviewace.payment;

import com.interviewace.payment.dto.RefundDto;
import com.interviewace.payment.service.PaymentService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Admin refund console: track every pending/completed refund and mark manual
 * refund transfers as done. Refunds are created elsewhere (settlement
 * reject-with-refund, professional no-show, cancellation) — this surface only
 * lists and completes them.
 */
@RestController
@RequestMapping("/api/admin/refunds")
@PreAuthorize("hasRole('ADMIN')")
public class AdminRefundController {

    private final PaymentService payments;
    private final com.interviewace.audit.AuditService audit;

    public AdminRefundController(PaymentService payments, com.interviewace.audit.AuditService audit) {
        this.payments = payments;
        this.audit = audit;
    }

    @GetMapping
    public List<RefundDto> refunds() {
        return payments.adminRefunds();
    }

    /** Record that the manual refund transfer completed (REFUND_PENDING → REFUNDED). */
    @PutMapping("/{paymentId}/mark-refunded")
    public RefundDto markRefunded(@PathVariable Long paymentId) {
        RefundDto dto = payments.markRefunded(paymentId);
        audit.log("REFUND_COMPLETED", "payment", paymentId, dto.reference());
        return dto;
    }
}
