package com.interviewace.notification.dto;

import com.interviewace.notification.domain.Notification;
import com.interviewace.notification.domain.NotificationType;

import java.time.Instant;

public record NotificationDto(
    Long id,
    NotificationType type,
    String title,
    String body,
    String url,
    boolean unread,
    Instant createdAt
) {
    public static NotificationDto from(Notification n) {
        return new NotificationDto(n.getId(), n.getNotifType(), n.getTitle(), n.getBody(),
            n.getUrl(), n.isUnread(), n.getCreatedAt());
    }
}
