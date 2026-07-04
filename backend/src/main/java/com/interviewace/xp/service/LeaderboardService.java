package com.interviewace.xp.service;

import com.interviewace.user.domain.User;
import com.interviewace.xp.dto.LeaderboardEntryDto;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class LeaderboardService {

    private final EntityManager em;

    public LeaderboardService(EntityManager em) {
        this.em = em;
    }

    /**
     * Time-windowed leaderboard: rank by XP earned since the cutoff (from the
     * xp_event log), not lifetime totals — so users move ranks automatically
     * as the window slides. Domain filter applies to the user's profile domain.
     */
    public List<LeaderboardEntryDto> topSince(String domain, java.time.Instant since, int limit, Long viewerId) {
        // Domain filter and LIMIT are pushed into the database — pulling every
        // user's window sum into the JVM scales with xp_event volume, not with
        // the page size actually requested.
        boolean hasDomain = domain != null && !domain.isBlank();
        String jpql = "SELECT u, p, SUM(e.amount) FROM XpEvent e "
            + "JOIN User u ON u.id = e.userId "
            + "JOIN DeveloperProfile p ON p.userId = e.userId "
            + "WHERE e.createdAt >= :since "
            + (hasDomain ? "AND lower(p.domain) = :domain " : "")
            + "GROUP BY u, p ORDER BY SUM(e.amount) DESC, u.id ASC";
        TypedQuery<Object[]> q = em.createQuery(jpql, Object[].class).setParameter("since", since);
        if (hasDomain) q.setParameter("domain", domain.toLowerCase());
        q.setMaxResults(limit);

        var out = new java.util.ArrayList<LeaderboardEntryDto>();
        int rank = 1;
        for (Object[] row : q.getResultList()) {
            User u = (User) row[0];
            var p = (com.interviewace.user.domain.DeveloperProfile) row[1];
            out.add(new LeaderboardEntryDto(
                rank++, u.getId(), u.getName(), u.getAvatarUrl(),
                ((Number) row[2]).intValue(),   // XP earned within the window
                p.getLevel(), p.getTotalSessions(), p.getStreakDays(), p.getDomain(),
                u.getId().equals(viewerId)
            ));
        }
        return out;
    }

    /**
     * Top N developers by XP. If domain is provided, filter by that domain.
     * Also returns the viewer's row if they're not in the top N (with their real rank).
     */
    public List<LeaderboardEntryDto> top(String domain, int limit, Long viewerId) {
        // Only users with genuinely earned XP are ranked — accounts that have
        // never completed anything (test/demo/fresh signups) never appear.
        String where = " WHERE p.xp > 0 ";
        if (domain != null && !domain.isBlank()) where += " AND lower(p.domain) = :domain ";

        String jpql = "SELECT u, p FROM User u JOIN DeveloperProfile p ON p.userId = u.id "
            + where + " ORDER BY p.xp DESC, p.level DESC, u.id ASC ";

        TypedQuery<Object[]> q = em.createQuery(jpql, Object[].class);
        if (domain != null && !domain.isBlank()) q.setParameter("domain", domain.toLowerCase());
        q.setMaxResults(limit);

        List<Object[]> rows = q.getResultList();
        return mapEntries(rows, viewerId, 1);
    }

    /**
     * Returns the viewer's leaderboard row with their real (possibly large) rank.
     */
    public LeaderboardEntryDto myEntry(Long viewerId, String domain) {
        if (viewerId == null) return null;
        // Unranked until the viewer has earned XP themselves.
        long myXp = em.createQuery(
                "SELECT COALESCE(p.xp, 0) FROM DeveloperProfile p WHERE p.userId = :uid", Number.class)
            .setParameter("uid", viewerId)
            .getResultStream().findFirst().map(Number::longValue).orElse(0L);
        if (myXp <= 0) return null;
        // Count how many ranked users have strictly more XP than the viewer
        String rankJpql = "SELECT COUNT(p2) FROM DeveloperProfile p2 "
            + "WHERE p2.xp > 0 AND p2.xp > (SELECT p.xp FROM DeveloperProfile p WHERE p.userId = :uid)";
        Long higher = em.createQuery(rankJpql, Long.class)
            .setParameter("uid", viewerId)
            .getSingleResult();

        String selfJpql = "SELECT u, p FROM User u JOIN DeveloperProfile p ON p.userId = u.id WHERE u.id = :uid";
        List<Object[]> rows = em.createQuery(selfJpql, Object[].class)
            .setParameter("uid", viewerId)
            .getResultList();
        if (rows.isEmpty()) return null;
        return mapEntries(rows, viewerId, higher.intValue() + 1).get(0);
    }

    /* ─────────────── helpers ─────────────── */

    private List<LeaderboardEntryDto> mapEntries(List<Object[]> rows, Long viewerId, int startRank) {
        int rank = startRank;
        var out = new java.util.ArrayList<LeaderboardEntryDto>(rows.size());
        for (Object[] r : rows) {
            User u = (User) r[0];
            com.interviewace.user.domain.DeveloperProfile p = (com.interviewace.user.domain.DeveloperProfile) r[1];
            out.add(new LeaderboardEntryDto(
                rank++,
                u.getId(),
                u.getName(),
                u.getAvatarUrl(),
                p.getXp(),
                p.getLevel(),
                p.getTotalSessions(),
                p.getStreakDays(),
                p.getDomain(),
                u.getId().equals(viewerId)
            ));
        }
        return out;
    }
}
