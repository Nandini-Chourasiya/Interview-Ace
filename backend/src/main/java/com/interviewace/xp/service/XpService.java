package com.interviewace.xp.service;

import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.domain.DeveloperProfile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * Centralizes XP accounting. Anyone can call awardXp(userId, amount, reason)
 * and the user's developer_profile.xp + .user_level get updated atomically.
 *
 * Level curve: each level needs (level * 200) more XP than the previous.
 *   Level 1 = 0–199 XP
 *   Level 2 = 200–599 XP    (+400)
 *   Level 3 = 600–1199 XP   (+600)
 *   Level 4 = 1200–1999 XP  (+800)
 *   Level N = sum_{i=1..N-1} (i * 200)
 */
@Service
public class XpService {

    private static final Logger log = LoggerFactory.getLogger(XpService.class);

    private final DeveloperProfileRepository profiles;
    private final NotificationService notifications;
    private final BadgeService badges;
    private final com.interviewace.xp.XpEventRepository events;

    public XpService(DeveloperProfileRepository profiles,
                     NotificationService notifications,
                     BadgeService badges,
                     com.interviewace.xp.XpEventRepository events) {
        this.profiles = profiles;
        this.notifications = notifications;
        this.badges = badges;
        this.events = events;
    }

    /** Award XP to a developer. Returns updated profile (or null if user has no dev profile). */
    @Transactional
    public DeveloperProfile awardXp(Long userId, int amount, String reason) {
        if (amount <= 0) return null;
        DeveloperProfile p = profiles.findById(userId).orElse(null);
        if (p == null) return null;

        int oldLevel = p.getLevel() == null ? 1 : p.getLevel();
        int newXp = (p.getXp() == null ? 0 : p.getXp()) + amount;
        int newLevel = levelForXp(newXp);

        p.setXp(newXp);
        p.setLevel(newLevel);

        // ── Streak tracking ──────────────────────────────────────────────
        // Bump streak based on UTC calendar days since last activity.
        Instant now = Instant.now();
        LocalDate today = now.atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate lastDay = p.getLastSessionAt() == null
            ? null
            : p.getLastSessionAt().atZone(ZoneOffset.UTC).toLocalDate();

        int currentStreak = p.getStreakDays() == null ? 0 : p.getStreakDays();
        if (lastDay == null) {
            currentStreak = 1;
        } else if (lastDay.equals(today)) {
            // already counted today — no streak change
        } else if (lastDay.plusDays(1).equals(today)) {
            currentStreak += 1;
        } else {
            // gap of more than one day — reset
            currentStreak = 1;
        }
        p.setStreakDays(currentStreak);
        p.setLastSessionAt(now);

        // Bump total sessions counter only on session-tagged events (not generic XP)
        if (reason != null && (reason.startsWith("ai-interview")
                              || reason.startsWith("gd:")
                              || reason.startsWith("pro-session"))) {
            int total = p.getTotalSessions() == null ? 0 : p.getTotalSessions();
            p.setTotalSessions(total + 1);
        }

        profiles.save(p);
        // Append to the XP log — powers the week/month leaderboards.
        events.save(new com.interviewace.xp.domain.XpEvent(userId, amount, reason));

        if (newLevel > oldLevel) {
            notifications.notify(userId, NotificationType.SYSTEM,
                "Leveled up!", "You reached level " + newLevel + " (+" + amount + " XP from " + reason + ")",
                "/profile/me");
        }

        // Check if this push triggers any badges
        badges.checkAndAwardForUser(userId);
        return p;
    }

    /** Returns the level you should be at given a total XP value. */
    public static int levelForXp(int xp) {
        int level = 1;
        int cumulative = 0;
        while (true) {
            int needed = level * 200;
            if (cumulative + needed > xp) return level;
            cumulative += needed;
            level++;
            if (level > 200) return level; // safety
        }
    }

    /** XP needed to reach the next level from current total. */
    public static int xpToNextLevel(int xp) {
        int level = levelForXp(xp);
        int cumulative = 0;
        for (int i = 1; i < level; i++) cumulative += i * 200;
        int needToReach = cumulative + (level * 200);
        return Math.max(0, needToReach - xp);
    }
}
