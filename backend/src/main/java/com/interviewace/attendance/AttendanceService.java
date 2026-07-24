package com.interviewace.attendance;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.attendance.domain.SessionAttendance;
import com.interviewace.common.ApiException;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.PaymentStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Presence tracking for live session rooms. The room client calls join on
 * entry, heartbeat every minute while connected, and leave on exit. Intervals
 * whose heartbeat went silent are truncated at the last heartbeat (+ a small
 * allowance), so a killed tab never inflates attendance.
 */
@Service
@Transactional
public class AttendanceService {

    /** Heartbeats arrive every ~60s; an interval is credited this far past the last one. */
    static final Duration HEARTBEAT_ALLOWANCE = Duration.ofSeconds(90);

    private final SessionAttendanceRepository attendance;
    private final MockSessionRepository sessions;
    private final PaymentRepository payments;

    public AttendanceService(SessionAttendanceRepository attendance,
                             MockSessionRepository sessions,
                             PaymentRepository payments) {
        this.attendance = attendance;
        this.sessions = sessions;
        this.payments = payments;
    }

    /**
     * Participant entered the room. For professional sessions this is also the
     * server-side payment gate: an unpaid session cannot be attended (the
     * previous gate lived only in the frontend).
     */
    public void join(Long userId, Long sessionId) {
        MockSession s = loadParticipating(userId, sessionId);
        Instant now = Instant.now();
        if (s.getSessionType() == SessionType.PROFESSIONAL) {
            boolean paid = payments.findBySessionId(sessionId)
                .map(p -> p.getStatus() == PaymentStatus.SUCCESS)
                .orElse(false);
            if (!paid) {
                throw new ApiException(org.springframework.http.HttpStatus.PAYMENT_REQUIRED,
                    "This session hasn't been paid for yet — complete the payment from My Sessions first");
            }
            // Entering the room STARTS the session (SCHEDULED → IN_PROGRESS).
            // Nothing else flips the status on join: the room client only sends
            // attendance beacons and never calls PUT /sessions/{id}/start, so a
            // genuinely-conducted session used to stay SCHEDULED. The stale
            // sweeper then marked it ABANDONED ("expired — never started"),
            // raised a wrongful 100% refund, and never created a settlement
            // (the professional's earnings never updated). Flipping to
            // IN_PROGRESS here lets the sweeper auto-complete it → settlement +
            // XP, and keeps it joinable in Upcoming for the whole active window
            // so either side can rejoin after a refresh / disconnect / leave.
            if (s.getStatus() == SessionStatus.SCHEDULED) {
                s.setStatus(SessionStatus.IN_PROGRESS);
                s.setStartedAt(now);
                sessions.save(s);
            }
        }
        // Reuse a still-open interval (double join from a reconnecting client).
        attendance.findFirstBySessionIdAndUserIdAndLeftAtIsNullOrderByJoinedAtDesc(sessionId, userId)
            .ifPresentOrElse(
                open -> { open.setLastSeenAt(now); attendance.save(open); },
                () -> attendance.save(new SessionAttendance(sessionId, userId, now)));
    }

    /** Keep-alive while connected; silently ignored if there's no open interval. */
    public void heartbeat(Long userId, Long sessionId) {
        loadParticipating(userId, sessionId);
        attendance.findFirstBySessionIdAndUserIdAndLeftAtIsNullOrderByJoinedAtDesc(sessionId, userId)
            .ifPresent(open -> { open.setLastSeenAt(Instant.now()); attendance.save(open); });
    }

    /** Participant left the room — closes the open interval. */
    public void leave(Long userId, Long sessionId) {
        loadParticipating(userId, sessionId);
        Instant now = Instant.now();
        attendance.findFirstBySessionIdAndUserIdAndLeftAtIsNullOrderByJoinedAtDesc(sessionId, userId)
            .ifPresent(open -> {
                open.setLastSeenAt(now);
                open.setLeftAt(now);
                attendance.save(open);
            });
    }

    /**
     * Total attended seconds for one participant, summing intervals. Open
     * intervals (no leave event — killed tab) are credited up to the last
     * heartbeat + allowance, capped at the session end when known.
     */
    @Transactional(readOnly = true)
    public int attendedSeconds(Long sessionId, Long userId, Instant sessionEnd) {
        List<SessionAttendance> rows = attendance.findBySessionIdAndUserIdOrderByJoinedAtAsc(sessionId, userId);
        long total = 0;
        for (SessionAttendance a : rows) {
            Instant end = a.getLeftAt() != null
                ? a.getLeftAt()
                : a.getLastSeenAt().plus(HEARTBEAT_ALLOWANCE);
            if (sessionEnd != null && end.isAfter(sessionEnd)) end = sessionEnd;
            if (end.isAfter(a.getJoinedAt())) {
                total += Duration.between(a.getJoinedAt(), end).getSeconds();
            }
        }
        return (int) Math.min(total, Integer.MAX_VALUE);
    }

    /** Raw intervals for the admin settlement detail view. */
    @Transactional(readOnly = true)
    public List<SessionAttendance> intervals(Long sessionId) {
        return attendance.findBySessionIdOrderByJoinedAtAsc(sessionId);
    }

    private MockSession loadParticipating(Long userId, Long sessionId) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        boolean participant =
            (s.getDeveloper() != null && s.getDeveloper().getId().equals(userId))
            || (s.getProfessional() != null && s.getProfessional().getId().equals(userId))
            || (s.getStrangerOpponent() != null && s.getStrangerOpponent().getId().equals(userId));
        if (!participant) throw ApiException.forbidden("Not a participant of this session");
        return s;
    }
}
