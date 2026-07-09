package com.interviewace.notification.domain;

import com.interviewace.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "notification_preference")
public class NotificationPreference extends BaseEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "session_requests_email", nullable = false)
    private boolean sessionRequestsEmail = true;
    @Column(name = "session_requests_push", nullable = false)
    private boolean sessionRequestsPush = true;

    @Column(name = "session_reminders_email", nullable = false)
    private boolean sessionRemindersEmail = true;
    @Column(name = "session_reminders_push", nullable = false)
    private boolean sessionRemindersPush = true;

    @Column(name = "ai_report_email", nullable = false)
    private boolean aiReportEmail = true;
    @Column(name = "ai_report_push", nullable = false)
    private boolean aiReportPush = false;

    @Column(name = "weekly_summary_email", nullable = false)
    private boolean weeklySummaryEmail = true;
    @Column(name = "weekly_summary_push", nullable = false)
    private boolean weeklySummaryPush = false;

    @Column(name = "community_replies_email", nullable = false)
    private boolean communityRepliesEmail = false;
    @Column(name = "community_replies_push", nullable = false)
    private boolean communityRepliesPush = true;

    @Column(name = "product_updates_email", nullable = false)
    private boolean productUpdatesEmail = false;
    @Column(name = "product_updates_push", nullable = false)
    private boolean productUpdatesPush = false;

    public NotificationPreference() {}

    public NotificationPreference(Long userId) {
        this.userId = userId;
    }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public boolean isSessionRequestsEmail() { return sessionRequestsEmail; }
    public void setSessionRequestsEmail(boolean v) { this.sessionRequestsEmail = v; }
    public boolean isSessionRequestsPush() { return sessionRequestsPush; }
    public void setSessionRequestsPush(boolean v) { this.sessionRequestsPush = v; }

    public boolean isSessionRemindersEmail() { return sessionRemindersEmail; }
    public void setSessionRemindersEmail(boolean v) { this.sessionRemindersEmail = v; }
    public boolean isSessionRemindersPush() { return sessionRemindersPush; }
    public void setSessionRemindersPush(boolean v) { this.sessionRemindersPush = v; }

    public boolean isAiReportEmail() { return aiReportEmail; }
    public void setAiReportEmail(boolean v) { this.aiReportEmail = v; }
    public boolean isAiReportPush() { return aiReportPush; }
    public void setAiReportPush(boolean v) { this.aiReportPush = v; }

    public boolean isWeeklySummaryEmail() { return weeklySummaryEmail; }
    public void setWeeklySummaryEmail(boolean v) { this.weeklySummaryEmail = v; }
    public boolean isWeeklySummaryPush() { return weeklySummaryPush; }
    public void setWeeklySummaryPush(boolean v) { this.weeklySummaryPush = v; }

    public boolean isCommunityRepliesEmail() { return communityRepliesEmail; }
    public void setCommunityRepliesEmail(boolean v) { this.communityRepliesEmail = v; }
    public boolean isCommunityRepliesPush() { return communityRepliesPush; }
    public void setCommunityRepliesPush(boolean v) { this.communityRepliesPush = v; }

    public boolean isProductUpdatesEmail() { return productUpdatesEmail; }
    public void setProductUpdatesEmail(boolean v) { this.productUpdatesEmail = v; }
    public boolean isProductUpdatesPush() { return productUpdatesPush; }
    public void setProductUpdatesPush(boolean v) { this.productUpdatesPush = v; }

    /** Whether this category should reach the user through any channel at all. */
    public boolean isEnabled(NotificationCategory category) {
        return switch (category) {
            case SESSION_REQUESTS -> sessionRequestsEmail || sessionRequestsPush;
            case SESSION_REMINDERS -> sessionRemindersEmail || sessionRemindersPush;
            case AI_REPORT -> aiReportEmail || aiReportPush;
            case WEEKLY_SUMMARY -> weeklySummaryEmail || weeklySummaryPush;
            case COMMUNITY_REPLIES -> communityRepliesEmail || communityRepliesPush;
            case PRODUCT_UPDATES -> productUpdatesEmail || productUpdatesPush;
        };
    }
}
