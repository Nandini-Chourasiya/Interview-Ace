package com.interviewace.refund;

import com.interviewace.refund.domain.RefundHistory;
import com.interviewace.refund.domain.RefundHistory.Status;
import com.interviewace.refund.dto.RefundDtos.RefundHistoryDto;
import com.interviewace.security.CurrentUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Records and reads first-class refund-history rows. Recording is best-effort —
 * a failure here is logged but never breaks the refund it is documenting.
 */
@Service
@Transactional
public class RefundHistoryService {

    private static final Logger log = LoggerFactory.getLogger(RefundHistoryService.class);

    private final RefundHistoryRepository repo;

    public RefundHistoryService(RefundHistoryRepository repo) {
        this.repo = repo;
    }

    /** Record a system-initiated refund event (no admin actor). */
    public void recordSystem(Long paymentId, Long userId, long amountPaise, String method,
                             String reference, Status status, String reason) {
        record(paymentId, userId, amountPaise, method, reference, status, reason, null, null);
    }

    /** Record an admin-driven refund event; actor read from the security context. */
    public void recordAdmin(Long paymentId, Long userId, long amountPaise, String method,
                            String reference, Status status, String reason) {
        Long adminId = null; String adminEmail = null;
        try { var p = CurrentUser.get(); adminId = p.id(); adminEmail = p.email(); }
        catch (Exception ignored) { /* no request context */ }
        record(paymentId, userId, amountPaise, method, reference, status, reason, adminId, adminEmail);
    }

    private void record(Long paymentId, Long userId, long amountPaise, String method,
                        String reference, Status status, String reason, Long adminId, String adminEmail) {
        try {
            RefundHistory h = new RefundHistory();
            h.setPaymentId(paymentId);
            h.setUserId(userId);
            h.setAmountPaise(amountPaise);
            h.setMethod(method);
            h.setReference(reference);
            h.setStatus(status);
            h.setReason(reason == null ? null : reason.substring(0, Math.min(reason.length(), 500)));
            h.setAdminId(adminId);
            h.setAdminEmail(adminEmail);
            repo.save(h);
        } catch (Exception e) {
            log.warn("Failed to record refund history for payment {}: {}", paymentId, e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public List<RefundHistoryDto> forPayment(Long paymentId) {
        return repo.findByPaymentIdOrderByCreatedAtAsc(paymentId).stream()
            .map(h -> new RefundHistoryDto(h.getId(), h.getPaymentId(), h.getUserId(), h.getAmountPaise(),
                h.getMethod(), h.getReference(), h.getStatus().name(), h.getReason(),
                h.getAdminEmail(), h.getCreatedAt()))
            .toList();
    }
}
