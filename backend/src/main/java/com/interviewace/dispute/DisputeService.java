package com.interviewace.dispute;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.attendance.AttendanceService;
import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Dispute lifecycle: a developer or professional raises an issue about a session
 * they were part of; an admin reviews the evidence (session details, payment
 * status, attendance) and resolves or dismisses it.
 */
@Service
@Transactional
public class DisputeService {

    private final DisputeRepository disputes;
    private final UserRepository users;
    private final MockSessionRepository sessions;
    private final PaymentRepository payments;
    private final AttendanceService attendance;
    private final NotificationService notifications;

    public DisputeService(DisputeRepository disputes, UserRepository users, MockSessionRepository sessions,
                          PaymentRepository payments, AttendanceService attendance, NotificationService notifications) {
        this.disputes = disputes;
        this.users = users;
        this.sessions = sessions;
        this.payments = payments;
        this.attendance = attendance;
        this.notifications = notifications;
    }

    /* ── user side ── */

    public DisputeDtos.Detail raise(Long raiserId, Long sessionId, String reason) {
        if (reason == null || reason.trim().length() < 10) {
            throw ApiException.badRequest("Please describe the issue (at least 10 characters).");
        }
        MockSession s = sessions.findById(sessionId).orElseThrow(() -> ApiException.notFound("Session"));
        Long dev = s.getDeveloper() == null ? null : s.getDeveloper().getId();
        Long pro = s.getProfessional() == null ? null : s.getProfessional().getId();
        if (!raiserId.equals(dev) && !raiserId.equals(pro)) {
            throw ApiException.forbidden("You were not part of this session");
        }
        if (disputes.existsBySessionIdAndRaisedByIdAndStatusIn(sessionId, raiserId,
                List.of(Dispute.Status.OPEN, Dispute.Status.UNDER_REVIEW))) {
            throw ApiException.badRequest("You already have an open dispute for this session");
        }
        Long against = raiserId.equals(dev) ? pro : dev;
        Dispute d = disputes.save(new Dispute(sessionId, raiserId, against, reason.trim()));
        return detail(d.getId());
    }

    @Transactional(readOnly = true)
    public List<DisputeDtos.Row> mine(Long userId) {
        return disputes.findByRaisedByIdOrderByCreatedAtDesc(userId).stream().map(this::row).toList();
    }

    /* ── admin side ── */

    @Transactional(readOnly = true)
    public List<DisputeDtos.Row> adminList(String status) {
        List<Dispute> rows;
        if (status == null || status.isBlank() || status.equalsIgnoreCase("all")) {
            rows = disputes.findAllByOrderByCreatedAtDesc();
        } else {
            Dispute.Status st;
            try { st = Dispute.Status.valueOf(status.trim().toUpperCase()); }
            catch (IllegalArgumentException e) { throw ApiException.badRequest("Unknown status: " + status); }
            rows = disputes.findByStatusOrderByCreatedAtDesc(st);
        }
        return rows.stream().map(this::row).toList();
    }

    @Transactional(readOnly = true)
    public DisputeDtos.Detail detail(Long id) {
        Dispute d = disputes.findById(id).orElseThrow(() -> ApiException.notFound("Dispute"));
        String raisedByRole = users.findById(d.getRaisedById())
            .map(u -> u.getRole().name()).orElse(null);

        String domain = null, sessionStatus = null, paymentStatus = null;
        Integer durationMin = null, devSec = null, proSec = null;
        Instant scheduledAt = null;
        if (d.getSessionId() != null) {
            MockSession s = sessions.findById(d.getSessionId()).orElse(null);
            if (s != null) {
                domain = s.getDomain();
                sessionStatus = s.getStatus() == null ? null : s.getStatus().name();
                durationMin = s.getDurationMin();
                scheduledAt = s.getScheduledAt();
                Instant end = s.getEndedAt() == null ? Instant.now() : s.getEndedAt();
                if (s.getDeveloper() != null) devSec = attendance.attendedSeconds(s.getId(), s.getDeveloper().getId(), end);
                if (s.getProfessional() != null) proSec = attendance.attendedSeconds(s.getId(), s.getProfessional().getId(), end);
            }
            paymentStatus = payments.findBySessionId(d.getSessionId())
                .map(p -> p.getStatus().name()).orElse("NONE");
        }
        return new DisputeDtos.Detail(
            d.getId(), d.getSessionId(), nameOf(d.getRaisedById()), raisedByRole, nameOf(d.getAgainstId()),
            d.getReason(), d.getStatus().name(), d.getResolution(), d.getCreatedAt(), d.getResolvedAt(),
            domain, sessionStatus, durationMin, scheduledAt, paymentStatus, devSec, proSec);
    }

    /** action: REVIEW | RESOLVE | DISMISS. resolution is shown to the raiser. */
    public DisputeDtos.Detail decide(Long id, String action, String resolution, Long adminId) {
        Dispute d = disputes.findById(id).orElseThrow(() -> ApiException.notFound("Dispute"));
        String note = resolution == null ? null : resolution.trim();
        switch (action == null ? "" : action.trim().toUpperCase()) {
            case "REVIEW" -> d.setStatus(Dispute.Status.UNDER_REVIEW);
            case "RESOLVE" -> {
                d.setStatus(Dispute.Status.RESOLVED);
                d.setResolvedAt(Instant.now());
                d.setResolvedById(adminId);
                if (note != null && !note.isBlank()) d.setResolution(note);
                notifications.notify(d.getRaisedById(), NotificationType.SYSTEM, "Dispute resolved",
                    note == null || note.isBlank() ? "Your dispute has been resolved." : note, "/sessions");
            }
            case "DISMISS" -> {
                d.setStatus(Dispute.Status.DISMISSED);
                d.setResolvedAt(Instant.now());
                d.setResolvedById(adminId);
                if (note != null && !note.isBlank()) d.setResolution(note);
                notifications.notify(d.getRaisedById(), NotificationType.SYSTEM, "Dispute closed",
                    note == null || note.isBlank() ? "Your dispute was reviewed and closed." : note, "/sessions");
            }
            default -> throw ApiException.badRequest("Unknown action: " + action);
        }
        disputes.save(d);
        return detail(id);
    }

    private DisputeDtos.Row row(Dispute d) {
        return new DisputeDtos.Row(d.getId(), d.getSessionId(), nameOf(d.getRaisedById()),
            nameOf(d.getAgainstId()), d.getReason(), d.getStatus().name(), d.getCreatedAt(), d.getResolvedAt());
    }

    private String nameOf(Long userId) {
        return userId == null ? null : users.findById(userId).map(u -> u.getName()).orElse(null);
    }
}
