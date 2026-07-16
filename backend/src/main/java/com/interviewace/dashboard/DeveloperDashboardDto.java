package com.interviewace.dashboard;

import java.time.LocalDate;
import java.util.List;

/**
 * Everything the developer dashboard shows that must be computed from real data
 * (never placeholders). All values are backend-authoritative:
 *
 *  - rank                 leaderboard rank, or null when the user is unranked
 *  - completedInterviews  number of COMPLETED AI mock interviews (never
 *                         Stranger/GD/Professional, never cancelled/incomplete)
 *  - avgAiScore           mean overall score across those AI reports (null if none)
 *  - xp/level/xp*         XP totals + level progress (same maths as StatsService)
 *  - streakDays           current daily-activity streak
 *  - longestStreak        best consecutive-day streak over all history
 *  - performance          latest completed AI scores, oldest → newest (newest last)
 *  - activity             per-day activity within the calendar window
 */
public record DeveloperDashboardDto(
    Integer rank,
    int completedInterviews,
    Integer avgAiScore,
    int xp,
    int level,
    int xpInLevel,
    int xpForLevel,
    int xpToNext,
    int streakDays,
    int longestStreak,
    List<PerformancePoint> performance,
    List<ActivityDay> activity
) {
    /** One completed AI interview: the date it finished and its overall score. */
    public record PerformancePoint(LocalDate date, int score) {}

    /** One day of activity: number of XP-earning actions and total XP earned. */
    public record ActivityDay(LocalDate date, int count, int xp) {}
}
