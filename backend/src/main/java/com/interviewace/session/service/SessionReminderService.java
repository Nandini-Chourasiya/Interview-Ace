package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.common.mail.Mailer;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Sends a "starting soon" reminder (in-app notification + email) once per
 * scheduled session, ~30 minutes before its start time.
 */
@Service
public class SessionReminderService {

    private static final Logger log = LoggerFactory.getLogger(SessionReminderService.class);
    private static final Duration REMINDER_WINDOW = Duration.ofMinutes(30);
    private static final DateTimeFormatter TIME_FMT =
        DateTimeFormatter.ofPattern("h:mm a").withZone(ZoneId.systemDefault());

    private final MockSessionRepository sessions;
    private final NotificationService notifications;
    private final Mailer mailer;

    public SessionReminderService(MockSessionRepository sessions,
                                  NotificationService notifications,
                                  Mailer mailer) {
        this.sessions = sessions;
        this.notifications = notifications;
        this.mailer = mailer;
    }

    @Scheduled(fixedDelay = 300_000, initialDelay = 60_000)
    @Transactional
    public void sendDueReminders() {
        Instant now = Instant.now();
        List<MockSession> due = sessions.findByStatusAndReminderSentFalseAndScheduledAtBetween(
            SessionStatus.SCHEDULED, now, now.plus(REMINDER_WINDOW));
        for (MockSession s : due) {
            remind(s, s.getDeveloper(), s.getProfessional());
            remind(s, s.getProfessional(), s.getDeveloper());
            s.setReminderSent(true);
            sessions.save(s);
        }
        if (!due.isEmpty()) {
            log.info("Sent reminders for {} upcoming session(s)", due.size());
        }
    }

    private void remind(MockSession s, User recipient, User counterpart) {
        if (recipient == null) return;
        String when = TIME_FMT.format(s.getScheduledAt());
        String withWhom = counterpart != null ? " with " + counterpart.getName() : "";
        String url = s.getRoomCode() != null ? "/interview/room/" + s.getRoomCode() : "/sessions";
        notifications.notify(
            recipient.getId(),
            NotificationType.SESSION_STARTING_SOON,
            "Session starting soon",
            (s.getDomain() != null ? s.getDomain() + " session" : "Your session") + withWhom + " starts at " + when,
            url
        );
        mailer.send(
            recipient.getEmail(),
            "Reminder: your InterviewAce session starts soon",
            "Hi " + recipient.getName() + ",\n\n"
                + "Your " + (s.getDomain() != null ? s.getDomain() + " " : "") + "session" + withWhom
                + " starts at " + when + ".\n"
                + "Join from your Sessions page when it's time.\n\n"
                + "— InterviewAce"
        );
    }
}
