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

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Checks a user's stats and auto-awards any badges they qualify for.
 * Qualification is keyed by the badge SLUG — a stable identifier. It must
 * NOT be keyed by the criteria column: that stores human-readable
 * expressions ("completed_ai_sessions>=1") which never matched the
 * qualification tokens, so no badge was ever awarded to anyone.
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

        Map<String, Boolean> qualifies = computeQualifications(p, userId);

        for (Badge b : badges.findAll()) {
            Boolean q = qualifies.get(b.getSlug());
            if (q == null || !q) continue;
            if (earned.existsByUserIdAndBadgeId(userId, b.getId())) continue;

            earned.save(new EarnedBadge(userId, b.getId()));
            notifications.notify(userId, NotificationType.SYSTEM,
                "Badge unlocked: " + b.getName(),
                b.getDescription() == null ? "Congrats!" : b.getDescription(),
                "/profile/me");
            log.info("Awarded badge '{}' to user {}", b.getSlug(), userId);

            // Live leaderboard: badge panels (Leaderboard, Dashboard) refresh on
            // this broadcast. Fire only AFTER the surrounding transaction commits
            // so a client refetching on the signal can't read pre-commit state.
            broadcastBadgeAfterCommit(userId, b.getSlug());
        }
    }

    public List<BadgeDto> listForUser(Long userId) {
        // Retroactive self-heal: users who qualified before a fix (or before
        // their next XP event) get their badges the moment they view the panel.
        try { checkAndAwardForUser(userId); } catch (Exception e) {
            log.warn("Badge check on list failed for user {}: {}", userId, e.getMessage());
        }
        var allBadges = badges.findAll();
        var owned = earned.findByUserId(userId).stream()
            .collect(java.util.stream.Collectors.toMap(EarnedBadge::getBadgeId, EarnedBadge::getEarnedAt));
        return allBadges.stream().map(b ->
            BadgeDto.of(b, owned.containsKey(b.getId()), owned.get(b.getId()))
        ).toList();
    }

    /* ─────────────── helpers ─────────────── */

    /**
     * Broadcast a leaderboard refresh signal once the current transaction
     * commits, so a client refetching on the signal reads post-commit state.
     * If no transaction is active (defensive — all callers here are
     * transactional), send immediately. A failed broadcast is logged, never
     * propagated: it must not roll back a badge award.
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
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }

    private Map<String, Boolean> computeQualifications(DeveloperProfile p, Long userId) {
        Map<String, Boolean> q = new HashMap<>();
        int sessions = p.getTotalSessions() == null ? 0 : p.getTotalSessions();
        int streak = p.getStreakDays() == null ? 0 : p.getStreakDays();
        int xp = p.getXp() == null ? 0 : p.getXp();

        q.put("first-interview", sessions >= 1);
        q.put("steady-hand", streak >= 10);
        q.put("marathoner", streak >= 30);
        // Top 100 by XP: fewer than 100 developers strictly above you (and you
        // must have actually earned something).
        q.put("top-100", xp > 0 && profiles.countByXpGreaterThan(xp) < 100);
        // Best communication score across the user's AI reports.
        q.put("sharp-tongue", bestCommunicationScore(userId) >= 90);
        // Distinct domains practised across completed sessions.
        q.put("all-domains", distinctDomains(userId) >= 6);
        return q;
    }

    private int bestCommunicationScore(Long userId) {
        Object r = em.createNativeQuery(
                "SELECT MAX(r.communication_score) FROM ai_report r "
                + "JOIN mock_session s ON s.id = r.session_id WHERE s.developer_id = :id")
            .setParameter("id", userId)
            .getSingleResult();
        return r == null ? 0 : ((Number) r).intValue();
    }

    private int distinctDomains(Long userId) {
        Object r = em.createNativeQuery(
                "SELECT COUNT(DISTINCT s.domain) FROM mock_session s "
                + "WHERE s.developer_id = :id AND s.status = 'COMPLETED' AND s.domain IS NOT NULL")
            .setParameter("id", userId)
            .getSingleResult();
        return r == null ? 0 : ((Number) r).intValue();
    }
}
