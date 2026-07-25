package com.interviewace.refund;

import com.interviewace.refund.domain.RefundDetails;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundDetailsRepository extends JpaRepository<RefundDetails, Long> {
}
