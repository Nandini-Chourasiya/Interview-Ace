package com.interviewace.notification.domain;

public enum NotificationCategory {
    SESSION_REQUESTS,
    SESSION_REMINDERS,
    AI_REPORT,
    WEEKLY_SUMMARY,
    COMMUNITY_REPLIES,
    PRODUCT_UPDATES;

    /**
     * Maps a notification event type to the preference category that gates it.
     * Returns null for types that are never suppressed — transactional/real-time
     * events (payments, reviews, matchmaking) always reach the user regardless
     * of notification settings; only the categories actually surfaced in the
     * Settings UI are gateable.
     */
    public static NotificationCategory forType(NotificationType type) {
        return switch (type) {
            case BOOKING_REQUEST_INCOMING, BOOKING_REQUEST_ACCEPTED,
                 BOOKING_REQUEST_REJECTED, BOOKING_REQUEST_CANCELLED -> SESSION_REQUESTS;
            case SESSION_STARTING_SOON -> SESSION_REMINDERS;
            case AI_REPORT_READY -> AI_REPORT;
            case COMMUNITY_REPLY -> COMMUNITY_REPLIES;
            case SYSTEM -> PRODUCT_UPDATES;
            case SESSION_COMPLETED, PAYMENT_RECEIVED, REVIEW_RECEIVED, MATCH_FOUND -> null;
        };
    }
}
