package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.mail.EmailTemplates;
import com.interviewace.common.mail.Mailer;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.user.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Sends a "starting soon" reminder (in-app notification + HTML email) ~10
 * minutes before a scheduled professional interview, exactly once per session
 * (guarded by {@link MockSession#isReminderSent()}). Reuses the existing
 * {@code @Scheduled} poller — no new scheduling system.
 *
 * Reminders go out ONLY for paid, still-SCHEDULED professional bookings.
 * Cancelled / abandoned / expired sessions leave the SCHEDULED status, so the
 * query never returns them; unpaid sessions are skipped without marking
 * reminderSent, so a just-completed payment can still be reminded on a later tick.
 */
@Service
public class SessionReminderService {

    private static final Logger log = LoggerFactory.getLogger(SessionReminderService.class);
    private static final Duration REMINDER_WINDOW = Duration.ofMinutes(10);
    private static final DateTimeFormatter TIME_FMT =
        DateTimeFormatter.ofPattern("h:mm a 'IST'").withZone(ZoneId.of("Asia/Kolkata"));

    private final MockSessionRepository sessions;
    private final NotificationService notifications;
    private final Mailer mailer;
    private final PaymentRepository payments;

    @Value("${interviewace.frontend-url:}")
    private String frontendUrl;

    public SessionReminderService(MockSessionRepository sessions,
                                  NotificationService notifications,
                                  Mailer mailer,
                                  PaymentRepository payments) {
        this.sessions = sessions;
        this.notifications = notifications;
        this.mailer = mailer;
        this.payments = payments;
    }

    /** Poll every minute so the ~10-minute reminder fires close to the mark. */
    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    @Transactional
    public void sendDueReminders() {
        Instant now = Instant.now();
        List<MockSession> due = sessions.findByStatusAndReminderSentFalseAndScheduledAtBetween(
            SessionStatus.SCHEDULED, now, now.plus(REMINDER_WINDOW));
        int sent = 0;
        for (MockSession s : due) {
            if (s.getSessionType() != SessionType.PROFESSIONAL) continue;
            boolean paid = payments.findBySessionId(s.getId())
                .map(p -> p.getStatus() == PaymentStatus.SUCCESS).orElse(false);
            if (!paid) continue; // don't mark reminderSent — a late payment can still be reminded

            remind(s, s.getDeveloper(), s.getProfessional());
            remind(s, s.getProfessional(), s.getDeveloper());
            s.setReminderSent(true);
            sessions.save(s);
            sent++;
        }
        if (sent > 0) log.info("Sent 10-minute reminders for {} upcoming session(s)", sent);
    }

    private void remind(MockSession s, User recipient, User counterpart) {
        if (recipient == null) return;
        String when = s.getScheduledAt() != null ? TIME_FMT.format(s.getScheduledAt()) : "soon";
        String withName = counterpart != null ? counterpart.getName() : "your interviewer";
        notifications.notify(recipient.getId(), NotificationType.SESSION_STARTING_SOON,
            "Interview starting soon",
            "Your interview with " + withName + " starts at " + when + " (~10 min).",
            "/sessions");
        String joinUrl = (frontendUrl == null || frontendUrl.isBlank())
            ? null : frontendUrl + "/interview/room/" + s.getId();
        mailer.sendHtml(recipient.getEmail(),
            "Reminder: your interview starts in 10 minutes",
            EmailTemplates.reminder(recipient.getName(), withName, s.getScheduledAt(), joinUrl));
    }
}
