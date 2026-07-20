package com.interviewace.session;

import com.interviewace.session.domain.RequestStatus;
import com.interviewace.session.domain.SessionRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SessionRequestRepository extends JpaRepository<SessionRequest, Long> {

    Page<SessionRequest> findByDeveloperIdOrderByCreatedAtDesc(Long developerId, Pageable pageable);

    Page<SessionRequest> findByProfessionalIdOrderByCreatedAtDesc(Long professionalId, Pageable pageable);

    List<SessionRequest> findByProfessionalIdAndStatus(Long professionalId, RequestStatus status);

    /** A developer's existing requests to one professional in a given state. */
    List<SessionRequest> findByDeveloperIdAndProfessionalIdAndStatus(
        Long developerId, Long professionalId, RequestStatus status);

    long countByProfessionalIdAndStatus(Long professionalId, RequestStatus status);

    long countByProfessionalId(Long professionalId);
}
