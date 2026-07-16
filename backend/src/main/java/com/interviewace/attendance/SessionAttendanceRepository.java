package com.interviewace.attendance;

import com.interviewace.attendance.domain.SessionAttendance;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SessionAttendanceRepository extends JpaRepository<SessionAttendance, Long> {

    List<SessionAttendance> findBySessionIdAndUserIdOrderByJoinedAtAsc(Long sessionId, Long userId);

    List<SessionAttendance> findBySessionIdOrderByJoinedAtAsc(Long sessionId);

    /** The participant's currently-open interval (joined, not yet left), if any. */
    Optional<SessionAttendance> findFirstBySessionIdAndUserIdAndLeftAtIsNullOrderByJoinedAtDesc(Long sessionId, Long userId);
}
