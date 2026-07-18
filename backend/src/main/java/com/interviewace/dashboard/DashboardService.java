package com.interviewace.dashboard;

import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.xp.dto.LeaderboardEntryDto;
import com.interviewace.xp.service.LeaderboardService;
import com.interviewace.xp.service.XpService;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Backend-authoritative dashboard aggregates. Every number here is derived from
 * real rows (mock_session / ai_report / xp_event / developer_profile) — the
 * frontend renders these values and never recomputes important metrics itself.
 */
@Service
@Transactional(readOnly = true)
public class DashboardService {

    /** Contribution-calendar window — the dashboard shows a month-wise year grid. */
    private static final int ACTIVITY_WINDOW_DAYS = 366;
    /** How many recent AI scores the performance chart shows at most. */
    private static final int PERFORMANCE_POINTS = 10;

    private final EntityManager em;
    private final DeveloperProfileRepository profiles;
    private final LeaderboardService leaderboard;

    public DashboardService(EntityManager em,
                            DeveloperProfileRepository profiles,
                            LeaderboardService leaderboard) {
        this.em = em;
        this.profiles = profiles;
        this.leaderboard = leaderboard;
    }

    public DeveloperDashboardDto forDeveloper(Long userId) {
        DeveloperProfile p = profiles.findById(userId).orElse(null);
        int xp = p == null || p.getXp() == null ? 0 : p.getXp();
        int level = p == null || p.getLevel() == null ? 1 : p.getLevel();
        int streak = p == null || p.getStreakDays() == null ? 0 : p.getStreakDays();

        // XP earned within the current level + the level's threshold (same maths
        // as StatsService so the dashboard and everywhere else agree).
        int cumulative = 0;
        for (int i = 1; i < level; i++) cumulative += i * 200;
        int xpInLevel = xp - cumulative;
        int xpForLevel = level * 200;
        int xpToNext = XpService.xpToNextLevel(xp);

        // Global rank straight from the leaderboard; null when unranked (xp == 0).
        LeaderboardEntryDto me = leaderboard.myEntry(userId, null);
        Integer rank = me == null ? null : me.rank();

        // Completed AI interviews ONLY (never Stranger/GD/Professional, never
        // cancelled/incomplete): count + average overall score from ai_report.
        Object[] agg = (Object[]) em.createQuery("""
            SELECT COUNT(r), AVG(r.overallScore)
            FROM MockSession s, AiReport r
            WHERE r.sessionId = s.id
              AND s.developer.id = :uid
              AND s.sessionType = :type
              AND s.status = :status
            """)
            .setParameter("uid", userId)
            .setParameter("type", SessionType.AI)
            .setParameter("status", SessionStatus.COMPLETED)
            .getSingleResult();
        int completed = agg[0] == null ? 0 : ((Number) agg[0]).intValue();
        Integer avgAiScore = agg[1] == null ? null : (int) Math.round(((Number) agg[1]).doubleValue());

        // Latest completed AI scores for the chart; fetched newest-first then
        // reversed so the caller gets oldest → newest (newest renders on the right).
        List<Object[]> perfRows = em.createQuery("""
            SELECT r.generatedAt, r.overallScore
            FROM MockSession s, AiReport r
            WHERE r.sessionId = s.id
              AND s.developer.id = :uid
              AND s.sessionType = :type
              AND s.status = :status
            ORDER BY r.generatedAt DESC
            """, Object[].class)
            .setParameter("uid", userId)
            .setParameter("type", SessionType.AI)
            .setParameter("status", SessionStatus.COMPLETED)
            .setMaxResults(PERFORMANCE_POINTS)
            .getResultList();
        List<DeveloperDashboardDto.PerformancePoint> performance = new ArrayList<>(perfRows.size());
        for (Object[] row : perfRows) {
            LocalDate d = ((Instant) row[0]).atZone(ZoneOffset.UTC).toLocalDate();
            performance.add(new DeveloperDashboardDto.PerformancePoint(d, ((Number) row[1]).intValue()));
        }
        Collections.reverse(performance);

        // Per-day activity from the XP log (each award = one practice action).
        // Grouped by UTC calendar day to match the streak logic in XpService.
        Instant since = LocalDate.now(ZoneOffset.UTC)
            .minusDays(ACTIVITY_WINDOW_DAYS).atStartOfDay(ZoneOffset.UTC).toInstant();
        @SuppressWarnings("unchecked")
        List<Object[]> actRows = em.createNativeQuery("""
            SELECT CAST(created_at AS DATE) AS d, COUNT(*) AS c, COALESCE(SUM(amount), 0) AS x
            FROM xp_event
            WHERE user_id = :uid AND created_at >= :since
            GROUP BY CAST(created_at AS DATE)
            """)
            .setParameter("uid", userId)
            .setParameter("since", Timestamp.from(since))
            .getResultList();
        List<DeveloperDashboardDto.ActivityDay> activity = new ArrayList<>(actRows.size());
        for (Object[] row : actRows) {
            LocalDate d = toLocalDate(row[0]);
            if (d == null) continue;
            activity.add(new DeveloperDashboardDto.ActivityDay(
                d, ((Number) row[1]).intValue(), ((Number) row[2]).intValue()));
        }

        return new DeveloperDashboardDto(rank, completed, avgAiScore, xp, level,
            xpInLevel, xpForLevel, xpToNext, streak, computeLongestStreak(userId),
            performance, activity);
    }

    /** Longest run of consecutive active (UTC) days across all history. */
    private int computeLongestStreak(Long userId) {
        @SuppressWarnings("unchecked")
        List<Object> rows = em.createNativeQuery(
                "SELECT DISTINCT CAST(created_at AS DATE) FROM xp_event WHERE user_id = :uid")
            .setParameter("uid", userId)
            .getResultList();
        List<LocalDate> dates = new ArrayList<>(rows.size());
        for (Object o : rows) {
            LocalDate d = toLocalDate(o);
            if (d != null) dates.add(d);
        }
        if (dates.isEmpty()) return 0;
        Collections.sort(dates);
        int best = 1, run = 1;
        for (int i = 1; i < dates.size(); i++) {
            if (dates.get(i).equals(dates.get(i - 1).plusDays(1))) {
                run++;
                best = Math.max(best, run);
            } else if (!dates.get(i).equals(dates.get(i - 1))) {
                run = 1;
            }
        }
        return best;
    }

    private static LocalDate toLocalDate(Object o) {
        if (o == null) return null;
        if (o instanceof java.sql.Date sd) return sd.toLocalDate();
        if (o instanceof LocalDate ld) return ld;
        if (o instanceof java.time.LocalDateTime ldt) return ldt.toLocalDate();
        if (o instanceof Instant inst) return inst.atZone(ZoneOffset.UTC).toLocalDate();
        return null;
    }
}
