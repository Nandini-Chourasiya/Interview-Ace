package com.interviewace.payment;

import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import org.springframework.data.domain.Page;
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
}
