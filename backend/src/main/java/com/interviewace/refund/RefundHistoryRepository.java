package com.interviewace.refund;

import com.interviewace.refund.domain.RefundHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RefundHistoryRepository extends JpaRepository<RefundHistory, Long> {
    List<RefundHistory> findByPaymentIdOrderByCreatedAtAsc(Long paymentId);
}
