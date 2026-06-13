package com.interviewace.notification;

import com.interviewace.notification.domain.Notification;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.notification.dto.NotificationDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final NotificationRepository repo;
    private final SimpMessagingTemplate broker;

    public NotificationService(NotificationRepository repo, SimpMessagingTemplate broker) {
        this.repo = repo;
        this.broker = broker;
    }

    /**
     * Create a notification, persist it, and broadcast to the user's WebSocket queue.
     * Broadcast failure (e.g. user offline) is non-fatal — persistence is what matters.
     */
    public NotificationDto notify(Long userId, NotificationType type, String title, String body, String url) {
        Notification saved = repo.save(new Notification(userId, type, title, body, url));
        NotificationDto dto = NotificationDto.from(saved);
        try {
            broker.convertAndSendToUser(String.valueOf(userId), "/queue/notifications", dto);
        } catch (Exception e) {
            log.warn("Failed to broadcast notification {} to user {}: {}", saved.getId(), userId, e.getMessage());
        }
        return dto;
    }

    /** Push an ephemeral event (e.g. match-found) without persisting. */
    public void pushEphemeral(Long userId, String destination, Object payload) {
        try {
            broker.convertAndSendToUser(String.valueOf(userId), destination, payload);
        } catch (Exception e) {
            log.warn("Failed to push ephemeral to user {}: {}", userId, e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public Page<NotificationDto> list(Long userId, int page, int size) {
        return repo.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size))
            .map(NotificationDto::from);
    }

    @Transactional(readOnly = true)
    public long unreadCount(Long userId) {
        return repo.countByUserIdAndUnread(userId, true);
    }

    public NotificationDto markRead(Long userId, Long notificationId) {
        Notification n = repo.findById(notificationId).orElse(null);
        if (n == null || !n.getUserId().equals(userId)) {
            return null;
        }
        n.setUnread(false);
        return NotificationDto.from(repo.save(n));
    }

    public int markAllRead(Long userId) {
        return repo.markAllReadFor(userId);
    }
}
