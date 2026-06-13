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
    Integer reviewCount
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
            null, null, null, null);
    }

    public static UserStatsDto forProfessional(long totalPaise, long thisMonthPaise,
                                               int rating, int reviewCount,
                                               long unreadNotifications) {
        return new UserStatsDto("PROFESSIONAL",
            null, null, null, null, null,
            null, null, null, null, null,
            unreadNotifications,
            totalPaise, thisMonthPaise, rating, reviewCount);
    }
}
