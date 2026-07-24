package com.interviewace.xp.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "earned_badge")
@IdClass(EarnedBadge.Key.class)
public class EarnedBadge {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Id
    @Column(name = "badge_id")
    private Long badgeId;

    @CreationTimestamp
    @Column(name = "earned_at", nullable = false, updatable = false)
    private Instant earnedAt;

    /** How many times the badge has been earned (>=1). One-time badges stay 1. */
    @Column(name = "times_earned", nullable = false)
    private int timesEarned = 1;

    /**
     * Streak badges only: cycles already credited toward the CURRENT streak run.
     * Reset to 0 when the streak breaks, so the next run can earn the badge
     * again. Unused (0) for non-streak badges.
     */
    @Column(name = "streak_run", nullable = false)
    private int streakRun = 0;

    public EarnedBadge() {}
    public EarnedBadge(Long userId, Long badgeId) { this.userId = userId; this.badgeId = badgeId; }

    public Long getUserId() { return userId; }
    public Long getBadgeId() { return badgeId; }
    public Instant getEarnedAt() { return earnedAt; }
    public int getTimesEarned() { return timesEarned; }
    public void setTimesEarned(int timesEarned) { this.timesEarned = timesEarned; }
    public int getStreakRun() { return streakRun; }
    public void setStreakRun(int streakRun) { this.streakRun = streakRun; }

    public static class Key implements Serializable {
        private Long userId;
        private Long badgeId;

        public Key() {}
        public Key(Long userId, Long badgeId) { this.userId = userId; this.badgeId = badgeId; }

        @Override public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Key k)) return false;
            return Objects.equals(userId, k.userId) && Objects.equals(badgeId, k.badgeId);
        }
        @Override public int hashCode() { return Objects.hash(userId, badgeId); }
    }
}
