package com.interviewace.notification.dto;

import com.interviewace.notification.domain.NotificationPreference;

public record NotificationPreferenceDto(
    boolean sessionRequestsEmail,
    boolean sessionRequestsPush,
    boolean sessionRemindersEmail,
    boolean sessionRemindersPush,
    boolean aiReportEmail,
    boolean aiReportPush,
    boolean weeklySummaryEmail,
    boolean weeklySummaryPush,
    boolean communityRepliesEmail,
    boolean communityRepliesPush,
    boolean productUpdatesEmail,
    boolean productUpdatesPush
) {
    public static NotificationPreferenceDto from(NotificationPreference p) {
        return new NotificationPreferenceDto(
            p.isSessionRequestsEmail(), p.isSessionRequestsPush(),
            p.isSessionRemindersEmail(), p.isSessionRemindersPush(),
            p.isAiReportEmail(), p.isAiReportPush(),
            p.isWeeklySummaryEmail(), p.isWeeklySummaryPush(),
            p.isCommunityRepliesEmail(), p.isCommunityRepliesPush(),
            p.isProductUpdatesEmail(), p.isProductUpdatesPush()
        );
    }

    public void applyTo(NotificationPreference p) {
        p.setSessionRequestsEmail(sessionRequestsEmail);
        p.setSessionRequestsPush(sessionRequestsPush);
        p.setSessionRemindersEmail(sessionRemindersEmail);
        p.setSessionRemindersPush(sessionRemindersPush);
        p.setAiReportEmail(aiReportEmail);
        p.setAiReportPush(aiReportPush);
        p.setWeeklySummaryEmail(weeklySummaryEmail);
        p.setWeeklySummaryPush(weeklySummaryPush);
        p.setCommunityRepliesEmail(communityRepliesEmail);
        p.setCommunityRepliesPush(communityRepliesPush);
        p.setProductUpdatesEmail(productUpdatesEmail);
        p.setProductUpdatesPush(productUpdatesPush);
    }
}
