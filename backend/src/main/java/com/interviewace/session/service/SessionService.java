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
import com.interviewace.xp.service.XpService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;

@Service
@Transactional
public class SessionService {

    private static final Logger log = LoggerFactory.getLogger(SessionService.class);

    /**
     * XP for finishing a peer (stranger) mock. Both participants interview each
     * other, so both can earn it — but ONLY if they genuinely stayed for the
     * session (see STRANGER_MIN_ATTENDANCE_PCT); a participant who leaves early
     * earns nothing. Calibrated against the other rewards after the rebalance:
     * AI interview 30 (flat, on completion), GD 50 full / 25 partial, professional 100.
     */
    static final int STRANGER_XP = 30;

    /**
     * A peer-mock participant must have attended at least this percentage of the
     * scheduled duration to earn STRANGER_XP. Mirrors the settlement system's
     * attendance bar so "completed the session" means the same thing everywhere.
     */
    static final int STRANGER_MIN_ATTENDANCE_PCT = 80;
    /**
     * XP for finishing a booked session with a verified professional — the
     * highest-value session. Awarded to the developer only; the professional is
     * paid for the session rather than earning XP (XP is developer progression,
     * and professionals have no developer profile to credit).
     */
    static final int PROFESSIONAL_XP = 100;

    /**
     * Grace minutes added to a professional session's booked duration: the
     * meeting stays active — joinable and not auto-ended — for exactly
     * duration + JOIN_GRACE_MIN (e.g. 30→35, 45→50, 60→65). Single source of
     * truth for the whole backend; the frontend mirrors it (Sessions.jsx,
     * ProfessionalDashboard.jsx).
     */
    public static final int JOIN_GRACE_MIN = 5;

    /** Non-booked sessions (peer matches etc.) stuck in SCHEDULED are abandoned after this many minutes. */
    public static final int UNSTARTED_ABANDON_MIN = 5;

    /**
     * A paid professional session cancelled at least this many minutes before
     * its scheduled start is refunded 100%; cancelling later forfeits the
     * payment. Single source of truth for the cancellation refund cutoff — it
     * mirrors the booking Terms &amp; Conditions shown before payment.
     */
    public static final int CANCEL_REFUND_CUTOFF_MIN = 60;

    private final MockSessionRepository sessions;
    private final ProfessionalProfileRepository proProfiles;
    private final com.interviewace.payment.PaymentRepository payments;
    private final XpService xp;
    private final com.interviewace.settlement.service.SettlementService settlements;
    private final com.interviewace.notification.NotificationService notifications;
    private final com.interviewace.attendance.AttendanceService attendance;

    public SessionService(MockSessionRepository sessions, ProfessionalProfileRepository proProfiles,
                          com.interviewace.payment.PaymentRepository payments,
                          XpService xp,
                          com.interviewace.settlement.service.SettlementService settlements,
                          com.interviewace.notification.NotificationService notifications,
                          com.interviewace.attendance.AttendanceService attendance) {
        this.sessions = sessions;
        this.proProfiles = proProfiles;
        this.payments = payments;
        this.xp = xp;
        this.settlements = settlements;
        this.notifications = notifications;
        this.attendance = attendance;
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
        // Server-side payment gate: an unpaid professional session cannot start
        // (previously enforced only by the frontend hiding the Join button).
        if (s.getSessionType() == SessionType.PROFESSIONAL && s.getStatus() == SessionStatus.SCHEDULED) {
            boolean paid = payments.findBySessionId(sessionId)
                .map(p -> p.getStatus() == com.interviewace.payment.domain.PaymentStatus.SUCCESS)
                .orElse(false);
            if (!paid) {
                throw new ApiException(org.springframework.http.HttpStatus.PAYMENT_REQUIRED,
                    "This session hasn't been paid for yet — complete the payment from My Sessions first");
            }
        }
        // Joining closes at scheduled start + duration + grace, for both
        // participants — the meeting only lives duration + JOIN_GRACE_MIN.
        if (s.getSessionType() == SessionType.PROFESSIONAL && s.getScheduledAt() != null
            && (s.getStatus() == SessionStatus.SCHEDULED || s.getStatus() == SessionStatus.IN_PROGRESS)) {
            int durationMin = s.getDurationMin() != null ? s.getDurationMin() : 45;
            Instant joinCloses = s.getScheduledAt().plusSeconds((durationMin + JOIN_GRACE_MIN) * 60L);
            if (Instant.now().isAfter(joinCloses)) {
                throw ApiException.badRequest("This session's time window has ended — joining is no longer possible");
            }
        }
        if (s.getStatus() == SessionStatus.SCHEDULED) {
            s.setStatus(SessionStatus.IN_PROGRESS);
            s.setStartedAt(Instant.now());
            sessions.save(s);
        }
        return toDto(s);
    }

    /** Mark session as COMPLETED. Awards completion XP and creates the settlement exactly once. */
    public SessionDto complete(Long userId, Long sessionId) {
        MockSession s = loadAndValidate(userId, sessionId);
        if (s.getStatus() == SessionStatus.COMPLETED) {
            // Already finished — never award twice.
            return toDto(s);
        }
        s.setStatus(SessionStatus.COMPLETED);
        s.setEndedAt(Instant.now());
        sessions.save(s);
        awardCompletionXp(s);
        // Marketplace: verify attendance and queue the payout for admin review.
        // Runs in the same transaction as the status flip; the settlement's
        // unique session_id makes it idempotent regardless.
        settlements.onProfessionalSessionCompleted(s.getId());
        return toDto(s);
    }

    /**
     * Cancel a still-scheduled session (either participant). If the developer
     * already paid, the payment flips to REFUND_PENDING for a 100% manual
     * refund — no settlement is ever created for a cancelled session.
     */
    public SessionDto cancel(Long userId, Long sessionId) {
        MockSession s = loadAndValidate(userId, sessionId);
        if (s.getStatus() != SessionStatus.SCHEDULED) {
            throw ApiException.badRequest("Only scheduled sessions can be cancelled — this one is " + s.getStatus());
        }
        Instant now = Instant.now();
        s.setStatus(SessionStatus.CANCELLED);
        s.setEndedAt(now);
        sessions.save(s);

        // Refund policy (matches the booking Terms & Conditions): a paid session
        // cancelled at least CANCEL_REFUND_CUTOFF_MIN before its scheduled start
        // gets a 100% refund; cancelling later forfeits the payment.
        boolean refundEligible = s.getScheduledAt() == null
            || !now.isAfter(s.getScheduledAt().minusSeconds(CANCEL_REFUND_CUTOFF_MIN * 60L));
        if (refundEligible) {
            settlements.onPaidSessionCancelled(sessionId, userId);
        } else {
            boolean paid = payments.findBySessionId(sessionId)
                .map(p -> p.getStatus() == com.interviewace.payment.domain.PaymentStatus.SUCCESS)
                .orElse(false);
            Long devId = s.getDeveloper() == null ? null : s.getDeveloper().getId();
            if (paid && devId != null) {
                notifications.notify(devId,
                    com.interviewace.notification.domain.NotificationType.BOOKING_REQUEST_CANCELLED,
                    "Session cancelled — no refund",
                    "Session #" + sessionId + " was cancelled less than 1 hour before its start time, "
                    + "so no refund is issued per the booking terms.",
                    "/sessions");
            }
        }
        // Tell the other participant.
        Long otherId = null;
        if (s.getDeveloper() != null && s.getDeveloper().getId().equals(userId)) {
            otherId = s.getProfessional() == null ? null : s.getProfessional().getId();
        } else if (s.getDeveloper() != null) {
            otherId = s.getDeveloper().getId();
        }
        if (otherId != null) {
            notifications.notify(otherId,
                com.interviewace.notification.domain.NotificationType.BOOKING_REQUEST_CANCELLED,
                "Session cancelled",
                "Session #" + sessionId + " was cancelled by the other participant.",
                "/sessions");
        }
        return toDto(s);
    }

    /**
     * Sessions that were never explicitly ended pile up as IN_PROGRESS (user
     * closed the tab mid-call) or stay SCHEDULED forever (never joined) and
     * flood the "Upcoming" tab with stale duplicates. End them automatically:
     *  - IN_PROGRESS past start + duration + JOIN_GRACE_MIN     → COMPLETED
     *  - SCHEDULED professional, unpaid at T-5min before start  → CANCELLED
     *  - SCHEDULED professional, paid but nobody joined before
     *    the join window closed (start + duration + grace)      → ABANDONED + full refund
     *  - any other SCHEDULED session nobody joined for 5 min    → ABANDONED
     */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60_000)
    public void endStaleSessions() {
        Instant now = Instant.now();
        for (MockSession s : sessions.findByStatus(SessionStatus.IN_PROGRESS)) {
            Instant started = s.getStartedAt() != null ? s.getStartedAt() : s.getCreatedAt();
            int durationMin = s.getDurationMin() != null ? s.getDurationMin() : 45;
            if (started != null && started.plusSeconds((durationMin + JOIN_GRACE_MIN) * 60L).isBefore(now)) {
                s.setStatus(SessionStatus.COMPLETED);
                s.setEndedAt(started.plusSeconds(durationMin * 60L));
                sessions.save(s);
                // The meeting is over (auto-ended) — same completion reward as an
                // explicit end. The IN_PROGRESS→COMPLETED flip means the next
                // sweep can't pick this session up again, so XP lands once.
                awardCompletionXp(s);
                settlements.onProfessionalSessionCompleted(s.getId());
            }
        }
        for (MockSession s : sessions.findByStatus(SessionStatus.SCHEDULED)) {
            // ── Professional bookings: precise windows around the scheduled time ──
            if (s.getSessionType() == SessionType.PROFESSIONAL && s.getScheduledAt() != null) {
                if (now.isAfter(s.getScheduledAt().minusSeconds(
                        com.interviewace.payment.service.PaymentService.PAY_DEADLINE_MIN * 60L))) {
                    boolean paid = payments.findBySessionId(s.getId())
                        .map(p -> p.getStatus() == com.interviewace.payment.domain.PaymentStatus.SUCCESS)
                        .orElse(false);
                    Long devId = s.getDeveloper() == null ? null : s.getDeveloper().getId();
                    Long proId = s.getProfessional() == null ? null : s.getProfessional().getId();
                    if (!paid) {
                        // Still unpaid when the payment window closed (5 minutes
                        // before start) — cancel so the slot isn't held hostage.
                        s.setStatus(SessionStatus.CANCELLED);
                        s.setEndedAt(now);
                        sessions.save(s);
                        if (devId != null) {
                            notifications.notify(devId,
                                com.interviewace.notification.domain.NotificationType.BOOKING_REQUEST_CANCELLED,
                                "Session cancelled — payment not completed",
                                "Session #" + s.getId() + " was cancelled because it wasn't paid at least "
                                    + com.interviewace.payment.service.PaymentService.PAY_DEADLINE_MIN
                                    + " minutes before the start time.",
                                "/sessions");
                        }
                        if (proId != null) {
                            notifications.notify(proId,
                                com.interviewace.notification.domain.NotificationType.BOOKING_REQUEST_CANCELLED,
                                "Session cancelled — developer didn't pay",
                                "Session #" + s.getId() + " was cancelled automatically: the developer didn't complete payment in time.",
                                "/sessions");
                        }
                    } else {
                        // Paid but nobody ever joined: once the join window closes
                        // (start + duration + grace) the meeting can never happen —
                        // the session is EXPIRED. Per the booking Terms & Conditions,
                        // an expired session (the candidate did not join within the
                        // valid window) is NOT refunded. A professional no-show where
                        // the developer DID join is handled separately by the
                        // settlement path, which refunds the developer.
                        int durationMin = s.getDurationMin() != null ? s.getDurationMin() : 45;
                        Instant joinCloses = s.getScheduledAt().plusSeconds((durationMin + JOIN_GRACE_MIN) * 60L);
                        if (now.isAfter(joinCloses)) {
                            s.setStatus(SessionStatus.ABANDONED);
                            s.setEndedAt(now);
                            sessions.save(s);
                            if (devId != null) {
                                notifications.notify(devId,
                                    com.interviewace.notification.domain.NotificationType.BOOKING_REQUEST_CANCELLED,
                                    "Session expired",
                                    "Session #" + s.getId() + " expired — it wasn't joined before its time window ended. "
                                    + "Per the booking terms, no refund is available for expired sessions.",
                                    "/sessions");
                            }
                            if (proId != null) {
                                notifications.notify(proId,
                                    com.interviewace.notification.domain.NotificationType.BOOKING_REQUEST_CANCELLED,
                                    "Session expired",
                                    "Session #" + s.getId() + " was closed — nobody joined before its time window ended.",
                                    "/sessions");
                            }
                        }
                    }
                }
                continue; // never falls through to the generic rule below
            }
            // ── Everything else stuck in SCHEDULED (peer matches that never
            //    started, rows orphaned by a crash): these have no booking
            //    window — if nobody joined within 5 minutes, close them out. ──
            Instant at = s.getScheduledAt() != null ? s.getScheduledAt() : s.getCreatedAt();
            if (at != null && at.plusSeconds(UNSTARTED_ABANDON_MIN * 60L).isBefore(now)) {
                s.setStatus(SessionStatus.ABANDONED);
                sessions.save(s);
                // Defensive: if money was somehow captured for one of these,
                // it must go back to the developer (100%).
                settlements.onPaidSessionCancelled(s.getId(), null);
            }
        }
    }

    /* ─────────────── helpers ─────────────── */

    /**
     * Completion XP — awarded only once the meeting is actually over, i.e. when a
     * session transitions to COMPLETED (explicitly via complete(), or when the
     * stale sweep auto-ends it). Callers must invoke this ONLY on that
     * transition; a session that is already COMPLETED never reaches here, so XP
     * cannot be granted twice.
     *
     *  - STRANGER      each peer earns STRANGER_XP, but only if they attended at
     *                  least STRANGER_MIN_ATTENDANCE_PCT of the scheduled duration
     *  - PROFESSIONAL  the developer earns PROFESSIONAL_XP (the pro is paid instead)
     *  - AI            deliberately excluded: AiReportService awards it when the
     *                  report is generated, so awarding here would double-count.
     *
     * The award is deferred to after-commit so XP can never be granted for a
     * completion that later rolls back. Failures are logged, never propagated —
     * ending a session must not fail because of the reward.
     */
    private void awardCompletionXp(MockSession s) {
        SessionType type = s.getSessionType();
        if (type != SessionType.STRANGER && type != SessionType.PROFESSIONAL) return;

        // Resolve everything up front: the entity may be detached after commit.
        final Long sessionId = s.getId();
        final Long devId = s.getDeveloper() == null ? null : s.getDeveloper().getId();
        final Long oppId = s.getStrangerOpponent() == null ? null : s.getStrangerOpponent().getId();
        final String domain = s.getDomain() == null || s.getDomain().isBlank() ? "general" : s.getDomain();
        // The peer-mock attendance gate is measured against the session end and
        // its scheduled duration (both set before this runs).
        final Instant endedAt = s.getEndedAt();
        final int durationMin = s.getDurationMin() != null ? s.getDurationMin() : 45;
        final long requiredSec = Math.round(durationMin * 60L * (STRANGER_MIN_ATTENDANCE_PCT / 100.0));

        Runnable award = () -> {
            try {
                if (type == SessionType.STRANGER) {
                    // Only participants who genuinely stayed for the session earn XP;
                    // an early-leaver falls short of the attendance bar and gets nothing.
                    if (devId != null && attendance.attendedSeconds(sessionId, devId, endedAt) >= requiredSec)
                        xp.awardXp(devId, STRANGER_XP, "stranger:" + domain);
                    if (oppId != null && attendance.attendedSeconds(sessionId, oppId, endedAt) >= requiredSec)
                        xp.awardXp(oppId, STRANGER_XP, "stranger:" + domain);
                } else {
                    if (devId != null) xp.awardXp(devId, PROFESSIONAL_XP, "pro-session:" + domain);
                }
            } catch (Exception e) {
                log.warn("Completion XP award failed for session {}: {}", sessionId, e.getMessage());
            }
        };

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() { award.run(); }
            });
        } else {
            award.run();
        }
    }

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
