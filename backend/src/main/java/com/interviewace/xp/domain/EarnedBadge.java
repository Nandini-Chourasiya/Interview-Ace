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

    public EarnedBadge() {}
    public EarnedBadge(Long userId, Long badgeId) { this.userId = userId; this.badgeId = badgeId; }

    public Long getUserId() { return userId; }
    public Long getBadgeId() { return badgeId; }
    public Instant getEarnedAt() { return earnedAt; }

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
