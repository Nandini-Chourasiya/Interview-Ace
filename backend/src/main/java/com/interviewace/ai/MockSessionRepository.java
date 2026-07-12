package com.interviewace.ai;

import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MockSessionRepository extends JpaRepository<MockSession, Long> {

    Page<MockSession> findByDeveloperIdAndSessionTypeOrderByCreatedAtDesc(
        Long developerId, SessionType type, Pageable pageable);

    @Query("""
        SELECT s FROM MockSession s
        WHERE (s.developer.id = :userId OR s.professional.id = :userId
               OR s.strangerOpponent.id = :userId)
        ORDER BY COALESCE(s.scheduledAt, s.createdAt) DESC
        """)
    Page<MockSession> findMine(@Param("userId") Long userId, Pageable pageable);

    Optional<MockSession> findByRoomCode(String roomCode);

    List<MockSession> findByStatus(SessionStatus status);

    long countByStatus(SessionStatus status);

    List<MockSession> findByProfessionalIdAndStatusIn(Long professionalId, List<SessionStatus> statuses);

    long countByProfessionalId(Long professionalId);

    long countByProfessionalIdAndStatus(Long professionalId, SessionStatus status);

    long countByProfessionalIdAndScheduledAtBetween(
        Long professionalId, java.time.Instant from, java.time.Instant to);

    List<MockSession> findByStatusAndReminderSentFalseAndScheduledAtBetween(
        SessionStatus status, java.time.Instant from, java.time.Instant to);
}
