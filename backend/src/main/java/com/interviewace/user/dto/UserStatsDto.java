package com.interviewace.user.dto;

import com.interviewace.xp.dto.LeaderboardEntryDto;

public record UserStatsDto(
    String role,
    // Developer-only fields (null for pros)
    Integer xp,
    Integer level,
    Integer xpToNext,
    Integer xpInLevel,
    Integer xpForLevel,
    Integer streakDays,
    Integer totalSessions,
    Integer badgesEarned,
    Integer rank,
    String domain,
    // Common
    Long unreadNotifications,
    // Professional-only (null for devs)
    Long totalEarnedPaise,
    Long thisMonthEarnedPaise,
    Integer rating,
    Integer reviewCount,
    Long pendingPayoutPaise,
    Long lastMonthEarnedPaise,
    Integer thisMonthSessions,
    Integer completedSessions,
    Integer acceptedRequests,
    // completed / accepted × 100; null until the pro has accepted a request
    Integer completionRatePct,
    // decided / received × 100; null until the pro has received a request
    Integer responseRatePct
) {
    public static UserStatsDto forDeveloper(int xp, int level, int xpToNext, int xpInLevel, int xpForLevel,
                                            int streak, int totalSessions, int badges,
                                            LeaderboardEntryDto myRank, String domain,
                                            long unreadNotifications) {
        return new UserStatsDto("DEVELOPER",
            xp, level, xpToNext, xpInLevel, xpForLevel,
            streak, totalSessions, badges,
            myRank == null ? null : myRank.rank(),
            domain,
            unreadNotifications,
            null, null, null, null,
            null, null, null, null, null, null, null);
    }

    public static UserStatsDto forProfessional(long totalPaise, long thisMonthPaise,
                                               int rating, int reviewCount,
                                               long unreadNotifications,
                                               long pendingPayoutPaise, long lastMonthPaise,
                                               int totalSessions, int thisMonthSessions,
                                               int completedSessions, int acceptedRequests,
                                               Integer completionRatePct, Integer responseRatePct) {
        return new UserStatsDto("PROFESSIONAL",
            null, null, null, null, null,
            null, totalSessions, null, null, null,
            unreadNotifications,
            totalPaise, thisMonthPaise, rating, reviewCount,
            pendingPayoutPaise, lastMonthPaise,
            thisMonthSessions, completedSessions, acceptedRequests,
            completionRatePct, responseRatePct);
    }
}
