package com.interviewace.verification;

import com.interviewace.verification.domain.VerificationRequest;
import com.interviewace.verification.domain.VerificationStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VerificationRequestRepository extends JpaRepository<VerificationRequest, Long> {

    List<VerificationRequest> findByProfessionalIdOrderBySubmittedAtDesc(Long professionalId);

    /** The open review cycle, if any (no decision recorded yet). */
    Optional<VerificationRequest> findFirstByProfessionalIdAndDecidedAtIsNullOrderBySubmittedAtDesc(Long professionalId);

    long countByStatus(VerificationStatus status);

    List<VerificationRequest> findTop200ByDecidedAtIsNotNullOrderByDecidedAtDesc();
}
