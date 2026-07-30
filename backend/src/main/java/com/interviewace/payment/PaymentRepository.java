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

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findBySessionId(Long sessionId);

    Optional<Payment> findByRazorpayOrderId(String razorpayOrderId);

    Page<Payment> findByPayerIdOrderByCreatedAtDesc(Long payerId, Pageable pageable);

    Page<Payment> findByPayeeIdOrderByCreatedAtDesc(Long payeeId, Pageable pageable);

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
