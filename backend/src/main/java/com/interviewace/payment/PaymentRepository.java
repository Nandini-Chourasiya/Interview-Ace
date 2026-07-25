package com.interviewace.payment;

import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findBySessionId(Long sessionId);

    Optional<Payment> findByRazorpayOrderId(String razorpayOrderId);

    Page<Payment> findByPayerIdOrderByCreatedAtDesc(Long payerId, Pageable pageable);

    Page<Payment> findByPayeeIdOrderByCreatedAtDesc(Long payeeId, Pageable pageable);

    List<Payment> findByPayeeIdAndStatus(Long payeeId, PaymentStatus status);

    // SQL aggregates — avoids loading a professional's whole payment history
    // into memory just to sum it.
    @Query("SELECT COALESCE(SUM(p.amountPaise), 0) FROM Payment p WHERE p.payeeId = :payeeId AND p.status = :status")
    long sumAmountByPayeeAndStatus(@Param("payeeId") Long payeeId, @Param("status") PaymentStatus status);

    // Bounded range only. The previous `(:to IS NULL OR ...)` form fails on
    // PostgreSQL when :to is null (a bare parameter in `:to IS NULL` has no
    // type context — "could not determine data type of parameter"); pass an
    // explicit upper bound instead.
    @Query("""
        SELECT COALESCE(SUM(p.amountPaise), 0) FROM Payment p
        WHERE p.payeeId = :payeeId AND p.status = :status
          AND p.updatedAt >= :from AND p.updatedAt < :to
        """)
    long sumAmountByPayeeAndStatusBetween(@Param("payeeId") Long payeeId,
                                          @Param("status") PaymentStatus status,
                                          @Param("from") Instant from,
                                          @Param("to") Instant to);

    long countByPayeeIdAndStatus(Long payeeId, PaymentStatus status);

    // Admin refund queue: pending + completed refunds, most-recently-changed first.
    List<Payment> findByStatusInOrderByUpdatedAtDesc(java.util.Collection<PaymentStatus> statuses);

    /**
     * Refund webhooks carry the provider payment id, not our own. A payment can
     * only ever hold one provider payment id, so this is unique in practice.
     */
    Optional<Payment> findByRazorpayPaymentId(String razorpayPaymentId);

    Optional<Payment> findByRazorpayRefundId(String razorpayRefundId);

    /**
     * Serialises concurrent refund attempts on the same payment. Two admins
     * clicking "Process refund" at once would otherwise both read APPROVED and
     * both call the provider; the row lock makes the second wait and then see
     * PROCESSING. Optimistic {@code @Version} and the unique index on
     * razorpay_refund_id are the backstops behind this.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") Long id);

    /**
     * A candidate's refunds, newest first — powers their refund tracker. Keyed on
     * {@code status} rather than {@code refund_state} because the settlement and
     * cancellation paths set only the former; callers read the fine-grained state
     * via {@link Payment#effectiveRefundState()}.
     */
    List<Payment> findByPayerIdAndStatusInOrderByUpdatedAtDesc(
        Long payerId, java.util.Collection<PaymentStatus> statuses);
}
