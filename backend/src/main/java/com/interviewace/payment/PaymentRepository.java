package com.interviewace.payment;

import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findBySessionId(Long sessionId);

    Optional<Payment> findByRazorpayOrderId(String razorpayOrderId);

    Page<Payment> findByPayerIdOrderByCreatedAtDesc(Long payerId, Pageable pageable);

    Page<Payment> findByPayeeIdOrderByCreatedAtDesc(Long payeeId, Pageable pageable);

    List<Payment> findByPayeeIdAndStatus(Long payeeId, PaymentStatus status);
}
