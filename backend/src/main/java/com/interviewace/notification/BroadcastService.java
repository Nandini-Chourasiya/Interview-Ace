package com.interviewace.notification;

import com.interviewace.common.ApiException;
import com.interviewace.common.mail.Mailer;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.domain.Role;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Platform-wide announcements: fan a message out as an in-app notification to
 * every user (optionally filtered by role), and optionally email them too.
 */
@Service
public class BroadcastService {

    private static final Logger log = LoggerFactory.getLogger(BroadcastService.class);

    private final EntityManager em;
    private final NotificationService notifications;
    private final Mailer mailer;

    public BroadcastService(EntityManager em, NotificationService notifications, Mailer mailer) {
        this.em = em;
        this.notifications = notifications;
        this.mailer = mailer;
    }

    /** role = DEVELOPER | PROFESSIONAL | ALL (default). Returns the recipient count. */
    @Transactional
    public int broadcast(String title, String body, String role, boolean sendEmail) {
        if (title == null || title.isBlank() || body == null || body.isBlank()) {
            throw ApiException.badRequest("A title and message are required");
        }
        Role roleFilter = null;
        if (role != null && !role.isBlank() && !role.equalsIgnoreCase("ALL")) {
            try { roleFilter = Role.valueOf(role.trim().toUpperCase()); }
            catch (IllegalArgumentException e) { throw ApiException.badRequest("Unknown role: " + role); }
        }
        var query = em.createQuery(
            "SELECT u.id, u.email, u.name FROM User u"
            + (roleFilter == null ? "" : " WHERE u.role = :role"), Object[].class);
        if (roleFilter != null) query.setParameter("role", roleFilter);
        return fanOut(title.trim(), body.trim(), sendEmail, query.getResultList());
    }

    private int fanOut(String title, String body, boolean sendEmail, List<Object[]> rows) {
        int count = 0;
        for (Object[] r : rows) {
            Long id = (Long) r[0];
            String email = (String) r[1];
            try {
                notifications.notify(id, NotificationType.SYSTEM, title, body, "/");
                if (sendEmail && email != null) {
                    mailer.send(email, title, body + "\n\n— InterviewAce");
                }
                count++;
            } catch (Exception e) {
                log.warn("Broadcast to user {} failed: {}", id, e.getMessage());
            }
        }
        log.info("Broadcast '{}' delivered to {} users (email={})", title, count, sendEmail);
        return count;
    }
}
