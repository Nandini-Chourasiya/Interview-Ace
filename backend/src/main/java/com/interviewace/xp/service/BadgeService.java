package com.interviewace.xp.service;

import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.xp.BadgeRepository;
import com.interviewace.xp.EarnedBadgeRepository;
import com.interviewace.xp.domain.Badge;
import com.interviewace.xp.domain.EarnedBadge;
import com.interviewace.xp.dto.BadgeDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;

/**
 * Checks a user's stats and auto-awards any badges they qualify for.
 * Qualification is keyed by the badge SLUG — a stable identifier.
 *
 * Badges come in three flavours:
 *   - ONE-TIME (first-interview, interviews-100, top-100/top-10/rank-1):
 *     awarded exactly once, and never removed once earned.
 *   - REPEATABLE-TOTAL (score-90): the earned count tracks a directly
 *     computable, monotonically-growing quantity (# of 90%+ interviews).
 *   - REPEATABLE-STREAK (streak-30, streak-100): earned once per completed
 *     streak cycle, and — crucially — again after the streak breaks and a new
 *     cycle is completed (LeetCode-style). streak_run tracks cycles credited to
 *     the CURRENT run and is reset to 0 when the streak drops, so a rebuilt
 *     streak earns the badge afresh.
 *
 * "Interviews" here means completed AI, Professional and Stranger sessions —
 * Group Discussions are NOT interviews (and aren't mock_session rows anyway).
 */
@Service
@Transactional
public class BadgeService {

    private static final Logger log = LoggerFactory.getLogger(BadgeService.class);

    private final BadgeRepository badges;
    private final EarnedBadgeRepository earned;
    private final DeveloperProfileRepository profiles;
    private final NotificationService notifications;
    private final jakarta.persistence.EntityManager em;
    private final SimpMessagingTemplate broker;

    public BadgeService(BadgeRepository badges,
                        EarnedBadgeRepository earned,
                        DeveloperProfileRepository profiles,
                        NotificationService notifications,
                        jakarta.persistence.EntityManager em,
                        SimpMessagingTemplate broker) {
        this.badges = badges;
        this.earned = earned;
        this.profiles = profiles;
        this.notifications = notifications;
        this.em = em;
        this.broker = broker;
    }

    public void checkAndAwardForUser(Long userId) {
        DeveloperProfile p = profiles.findById(userId).orElse(null);
        if (p == null) return;

        int streak = p.getStreakDays() == null ? 0 : p.getStreakDays();
        int xp = p.getXp() == null ? 0 : p.getXp();
        // Number of developers strictly above this user by XP → rank = that + 1.
        long above = xp > 0 ? profiles.countByXpGreaterThan(xp) : Long.MAX_VALUE;

        for (Badge b : badges.findAll()) {
            switch (b.getSlug()) {
                case "first-interview" -> awardOnce(userId, b, interviewCount(userId) >= 1);
                case "interviews-100"  -> awardOnce(userId, b, interviewCount(userId) >= 100);
                case "top-100"         -> awardOnce(userId, b, xp > 0 && above < 100);
                case "top-10"          -> awardOnce(userId, b, xp > 0 && above < 10);
                case "rank-1"          -> awardOnce(userId, b, xp > 0 && above == 0);
                case "score-90"        -> awardRepeatableTotal(userId, b, highScoreInterviewCount(userId));
                case "streak-30"       -> awardRepeatableStreak(userId, b, streak, 30);
                case "streak-100"      -> awardRepeatableStreak(userId, b, streak, 100);
                default -> { /* unknown slug — nothing to award */ }
            }
        }
    }

    public List<BadgeDto> listForUser(Long userId) {
        // Retroactive self-heal: users who qualified before a fix (or before
        // their next XP event) get their badges the moment they view the panel.
        try { checkAndAwardForUser(userId); } catch (Exception e) {
            log.warn("Badge check on list failed for user {}: {}", userId, e.getMessage());
        }
        var owned = earned.findByUserId(userId).stream()
            .collect(java.util.stream.Collectors.toMap(EarnedBadge::getBadgeId, eb -> eb));
        return badges.findAll().stream().map(b -> {
            EarnedBadge eb = owned.get(b.getId());
            return BadgeDto.of(b, eb != null, eb == null ? null : eb.getEarnedAt(),
                eb == null ? 0 : eb.getTimesEarned());
        }).toList();
    }

    /* ─────────────── award helpers ─────────────── */

    /** One-time badge: award exactly once when the condition first holds. */
    private void awardOnce(Long userId, Badge b, boolean qualifies) {
        if (!qualifies) return;
        if (earned.existsByUserIdAndBadgeId(userId, b.getId())) return;
        EarnedBadge eb = new EarnedBadge(userId, b.getId());
        eb.setTimesEarned(1);
        earned.save(eb);
        afterEarned(userId, b, 1);
    }

    /**
     * Repeatable badge whose lifetime total is directly computable and only
     * ever grows (e.g. count of 90%+ interviews). Bump the earned count up to
     * that total, notifying once per new increment.
     */
    private void awardRepeatableTotal(Long userId, Badge b, int target) {
        if (target < 1) return;
        EarnedBadge eb = earned.findByUserIdAndBadgeId(userId, b.getId()).orElse(null);
        int current = eb == null ? 0 : eb.getTimesEarned();
        if (target <= current) return;
        if (eb == null) eb = new EarnedBadge(userId, b.getId());
        eb.setTimesEarned(target);
        earned.save(eb);
        afterEarned(userId, b, target);
    }

    /**
     * Repeatable streak badge with true reset-aware cycle counting. `streak` is
     * the user's CURRENT streak in days; `interval` is the cycle length (30/100).
     * streak_run holds cycles already credited to the current run:
     *   - a drop below streak_run*interval means the streak reset → clear it,
     *     so a new run can earn the badge again;
     *   - each newly-completed cycle in the current run bumps the lifetime count.
     * The lifetime count (times_earned) never decreases.
     */
    private void awardRepeatableStreak(Long userId, Badge b, int streak, int interval) {
        EarnedBadge eb = earned.findByUserIdAndBadgeId(userId, b.getId()).orElse(null);
        int credited = eb == null ? 0 : eb.getStreakRun();
        if (streak < (long) credited * interval) credited = 0; // streak broke → new run
        int runCycles = streak / interval;

        if (runCycles <= credited) {
            // No new cycle. Persist a detected reset so the next run starts clean.
            if (eb != null && eb.getStreakRun() != credited) {
                eb.setStreakRun(credited);
                earned.save(eb);
            }
            return;
        }
        int delta = runCycles - credited;
        int total = (eb == null ? 0 : eb.getTimesEarned()) + delta;
        if (eb == null) eb = new EarnedBadge(userId, b.getId());
        eb.setTimesEarned(total);
        eb.setStreakRun(runCycles);
        earned.save(eb);
        afterEarned(userId, b, total);
    }

    /** Notify + log + broadcast after a badge is earned (or earned again). */
    private void afterEarned(Long userId, Badge b, int times) {
        String title = times > 1
            ? "Badge earned again: " + b.getName() + " ×" + times
            : "Badge unlocked: " + b.getName();
        notifications.notify(userId, NotificationType.SYSTEM, title,
            b.getDescription() == null ? "Congrats!" : b.getDescription(), "/profile/me");
        log.info("Awarded badge '{}' (x{}) to user {}", b.getSlug(), times, userId);
        broadcastBadgeAfterCommit(userId, b.getSlug());
    }

    /* ─────────────── stat queries ─────────────── */

    /** Completed AI / Professional / Stranger sessions the user took part in (GD excluded). */
    private int interviewCount(Long userId) {
        Object r = em.createNativeQuery(
                "SELECT COUNT(*) FROM mock_session s "
                + "WHERE (s.developer_id = :id OR s.stranger_opponent_id = :id) "
                + "AND s.status = 'COMPLETED' "
                + "AND s.session_type IN ('AI','PROFESSIONAL','STRANGER')")
            .setParameter("id", userId)
            .getSingleResult();
        return r == null ? 0 : ((Number) r).intValue();
    }

    /** Number of the user's AI interviews scoring 90%+ overall. */
    private int highScoreInterviewCount(Long userId) {
        Object r = em.createNativeQuery(
                "SELECT COUNT(*) FROM ai_report r "
                + "JOIN mock_session s ON s.id = r.session_id "
                + "WHERE s.developer_id = :id AND r.overall_score >= 90")
            .setParameter("id", userId)
            .getSingleResult();
        return r == null ? 0 : ((Number) r).intValue();
    }

    /* ─────────────── broadcast ─────────────── */

    /**
     * Broadcast a leaderboard refresh signal once the current transaction
     * commits, so a client refetching on the signal reads post-commit state.
     * If no transaction is active, send immediately. A failed broadcast is
     * logged, never propagated: it must not roll back a badge award.
     */
    private void broadcastBadgeAfterCommit(Long userId, String badgeSlug) {
        Runnable send = () -> {
            try {
                broker.convertAndSend("/topic/leaderboard",
                    java.util.Map.of("type", "badge", "userId", userId, "badgeSlug", badgeSlug));
            } catch (Exception e) {
                log.warn("Leaderboard broadcast failed for badge {} user {}: {}", badgeSlug, userId, e.getMessage());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() { send.run(); }
            });
        } else {
            send.run();
        }
    }
}
