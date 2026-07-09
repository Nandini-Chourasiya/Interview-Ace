CREATE TABLE notification_preference (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    session_requests_email BOOLEAN NOT NULL DEFAULT TRUE,
    session_requests_push BOOLEAN NOT NULL DEFAULT TRUE,
    session_reminders_email BOOLEAN NOT NULL DEFAULT TRUE,
    session_reminders_push BOOLEAN NOT NULL DEFAULT TRUE,
    ai_report_email BOOLEAN NOT NULL DEFAULT TRUE,
    ai_report_push BOOLEAN NOT NULL DEFAULT FALSE,
    weekly_summary_email BOOLEAN NOT NULL DEFAULT TRUE,
    weekly_summary_push BOOLEAN NOT NULL DEFAULT FALSE,
    community_replies_email BOOLEAN NOT NULL DEFAULT FALSE,
    community_replies_push BOOLEAN NOT NULL DEFAULT TRUE,
    product_updates_email BOOLEAN NOT NULL DEFAULT FALSE,
    product_updates_push BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
