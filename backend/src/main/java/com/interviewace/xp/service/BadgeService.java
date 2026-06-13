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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Checks a user's stats and auto-awards any badges they qualify for.
 * Criteria are stored in `badge.criteria` as compact tokens:
 *
 *   first_interview        — totalSessions >= 1
 *   streak_10              — streakDays >= 10
 *   top_100                — (placeholder — based on leaderboard rank, not enforced yet)
 *   comm_90                — communication avg >= 90 (placeholder)
 *   streak_30              — streakDays >= 30
 *   all_domains_6          — distinct domains practised >= 6 (placeholder)
 *
 * Unknown criteria are simply skipped — keeps the system forgiving.
 */
@Service
@Transactional
public class BadgeService {

    private static final Logger log = LoggerFactory.getLogger(BadgeService.class);

    private final BadgeRepository badges;
    private final EarnedBadgeRepository earned;
    private final DeveloperProfileRepository profiles;
    private final NotificationService notifications;

    public BadgeService(BadgeRepository badges,
                        EarnedBadgeRepository earned,
                        DeveloperProfileRepository profiles,
                        NotificationService notifications) {
        this.badges = badges;
        this.earned = earned;
        this.profiles = profiles;
        this.notifications = notifications;
    }

    public void checkAndAwardForUser(Long userId) {
        DeveloperProfile p = profiles.findById(userId).orElse(null);
        if (p == null) return;

        Map<String, Boolean> qualifies = computeQualifications(p, userId);

        for (Badge b : badges.findAll()) {
            String c = b.getCriteria();
            if (c == null || c.isBlank()) continue;
            Boolean q = qualifies.get(c.trim());
            if (q == null || !q) continue;
            if (earned.existsByUserIdAndBadgeId(userId, b.getId())) continue;

            earned.save(new EarnedBadge(userId, b.getId()));
            notifications.notify(userId, NotificationType.SYSTEM,
                "Badge unlocked: " + b.getName(),
                b.getDescription() == null ? "Congrats!" : b.getDescription(),
                "/profile/me");
            log.info("Awarded badge '{}' to user {}", b.getSlug(), userId);
        }
    }

    public List<BadgeDto> listForUser(Long userId) {
        var allBadges = badges.findAll();
        var owned = earned.findByUserId(userId).stream()
            .collect(java.util.stream.Collectors.toMap(EarnedBadge::getBadgeId, EarnedBadge::getEarnedAt));
        return allBadges.stream().map(b ->
            BadgeDto.of(b, owned.containsKey(b.getId()), owned.get(b.getId()))
        ).toList();
    }

    /* ─────────────── helpers ─────────────── */

    private Map<String, Boolean> computeQualifications(DeveloperProfile p, Long userId) {
        Map<String, Boolean> q = new HashMap<>();
        int sessions = p.getTotalSessions() == null ? 0 : p.getTotalSessions();
        int streak = p.getStreakDays() == null ? 0 : p.getStreakDays();
        int xp = p.getXp() == null ? 0 : p.getXp();

        q.put("first_interview", sessions >= 1);
        q.put("streak_10", streak >= 10);
        q.put("streak_30", streak >= 30);
        // Top 100 by XP: fewer than 100 developers strictly above you (and you
        // must have actually earned something).
        q.put("top_100", xp > 0 && profiles.countByXpGreaterThan(xp) < 100);
        q.put("comm_90", false);              // would need ai_report averages
        q.put("all_domains_6", false);        // would need distinct domain query
        return q;
    }
}
