package com.interviewace.verification;

import com.interviewace.verification.domain.VerificationDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VerificationDocumentRepository extends JpaRepository<VerificationDocument, Long> {

    List<VerificationDocument> findByProfessionalIdOrderByUploadedAtDesc(Long professionalId);

    long countByProfessionalId(Long professionalId);

    /** Duplicate detection: the same bytes uploaded by a DIFFERENT professional. */
    List<VerificationDocument> findByContentHashAndProfessionalIdNot(String contentHash, Long professionalId);
}
