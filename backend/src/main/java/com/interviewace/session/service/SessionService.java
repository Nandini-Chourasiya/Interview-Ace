package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.ApiException;
import com.interviewace.session.dto.SessionDto;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@Transactional
public class SessionService {

    private final MockSessionRepository sessions;
    private final ProfessionalProfileRepository proProfiles;
    private final com.interviewace.payment.PaymentRepository payments;

    public SessionService(MockSessionRepository sessions, ProfessionalProfileRepository proProfiles,
                          com.interviewace.payment.PaymentRepository payments) {
        this.sessions = sessions;
        this.proProfiles = proProfiles;
        this.payments = payments;
    }

    @Transactional(readOnly = true)
    public Page<SessionDto> listMine(Long userId, int page, int size) {
        return sessions.findMine(userId, PageRequest.of(page, size)).map(this::toDto);
    }

    @Transactional(readOnly = true)
    public SessionDto detail(Long userId, Long sessionId) {
        MockSession s = loadAndValidate(userId, sessionId);
        return toDto(s);
    }

    /** Mark session as IN_PROGRESS — call when participant joins the live room. */
    public SessionDto start(Long userId, Long sessionId) {
        MockSession s = loadAndValidate(userId, sessionId);
        if (s.getStatus() == SessionStatus.SCHEDULED) {
            s.setStatus(SessionStatus.IN_PROGRESS);
            s.setStartedAt(Instant.now());
            sessions.save(s);
        }
        return toDto(s);
    }

    /** Mark session as COMPLETED. */
    public SessionDto complete(Long userId, Long sessionId) {
        MockSession s = loadAndValidate(userId, sessionId);
        if (s.getStatus() == SessionStatus.COMPLETED) {
            return toDto(s);
        }
        s.setStatus(SessionStatus.COMPLETED);
        s.setEndedAt(Instant.now());
        sessions.save(s);
        return toDto(s);
    }

    /**
     * Sessions that were never explicitly ended pile up as IN_PROGRESS (user
     * closed the tab mid-call) or stay SCHEDULED forever (never joined) and
     * flood the "Upcoming" tab with stale duplicates. End them automatically:
     *  - IN_PROGRESS past start + duration + 30min grace → COMPLETED
     *  - SCHEDULED more than 24h past its scheduled time  → ABANDONED
     */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60_000)
    public void endStaleSessions() {
        Instant now = Instant.now();
        for (MockSession s : sessions.findByStatus(SessionStatus.IN_PROGRESS)) {
            Instant started = s.getStartedAt() != null ? s.getStartedAt() : s.getCreatedAt();
            int durationMin = s.getDurationMin() != null ? s.getDurationMin() : 45;
            if (started != null && started.plusSeconds((durationMin + 30) * 60L).isBefore(now)) {
                s.setStatus(SessionStatus.COMPLETED);
                s.setEndedAt(started.plusSeconds(durationMin * 60L));
                sessions.save(s);
            }
        }
        for (MockSession s : sessions.findByStatus(SessionStatus.SCHEDULED)) {
            Instant at = s.getScheduledAt() != null ? s.getScheduledAt() : s.getCreatedAt();
            if (at != null && at.plusSeconds(24 * 3600L).isBefore(now)) {
                s.setStatus(SessionStatus.ABANDONED);
                sessions.save(s);
            }
        }
    }

    /* ─────────────── helpers ─────────────── */

    private MockSession loadAndValidate(Long userId, Long sessionId) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        boolean isDeveloper = s.getDeveloper() != null && s.getDeveloper().getId().equals(userId);
        boolean isProfessional = s.getProfessional() != null && s.getProfessional().getId().equals(userId);
        // Stranger matches store the second user as strangerOpponent — without
        // this check the matched peer gets 403 on their own session (stuck on
        // "Connecting…", no chat, no video dial).
        boolean isStranger = s.getStrangerOpponent() != null && s.getStrangerOpponent().getId().equals(userId);
        if (!isDeveloper && !isProfessional && !isStranger) {
            throw ApiException.forbidden("Not a participant of this session");
        }
        return s;
    }

    private SessionDto toDto(MockSession s) {
        User dev = s.getDeveloper();
        User pro = s.getProfessional();
        Integer rate = null;
        if (pro != null) {
            rate = proProfiles.findById(pro.getId())
                .map(ProfessionalProfile::getHourlyRatePaise)
                .orElse(null);
        }
        Long amount = (rate != null && s.getDurationMin() != null && s.getSessionType() == SessionType.PROFESSIONAL)
            ? (long) rate * s.getDurationMin() / 60L
            : null;

        User opp = s.getStrangerOpponent();

        // Payment status: only meaningful for professional sessions.
        String paymentStatus = "NONE";
        if (s.getSessionType() == SessionType.PROFESSIONAL) {
            paymentStatus = payments.findBySessionId(s.getId())
                .map(p -> p.getStatus() == com.interviewace.payment.domain.PaymentStatus.SUCCESS ? "PAID" : "PENDING")
                .orElse("PENDING");
        }

        return new SessionDto(
            s.getId(),
            s.getSessionType(),
            s.getStatus(),
            dev == null ? null : dev.getId(),
            dev == null ? null : dev.getName(),
            dev == null ? null : dev.getAvatarUrl(),
            pro == null ? null : pro.getId(),
            pro == null ? null : pro.getName(),
            pro == null ? null : pro.getAvatarUrl(),
            opp == null ? null : opp.getId(),
            opp == null ? null : opp.getName(),
            opp == null ? null : opp.getAvatarUrl(),
            s.getDomain(),
            s.getTargetLevel(),
            s.getMode(),
            s.isCameraEnabled(),
            s.getScheduledAt(),
            s.getStartedAt(),
            s.getEndedAt(),
            s.getRoomCode(),
            s.getDurationMin(),
            rate,
            amount,
            paymentStatus
        );
    }
}
