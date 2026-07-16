package com.interviewace.verification;

import com.interviewace.verification.domain.VerificationEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VerificationEventRepository extends JpaRepository<VerificationEvent, Long> {

    List<VerificationEvent> findByProfessionalIdOrderByCreatedAtAsc(Long professionalId);
}
