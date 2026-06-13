package com.interviewace.xp.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * Append-only log of every XP award. The cumulative total lives on
 * developer_profile.xp; this log makes time-windowed leaderboards
 * ("this week", "this month") possible.
 */
@Entity
@Table(name = "xp_event")
public class XpEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false)
    private Integer amount;

    @Column(length = 80)
    private String reason;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected XpEvent() {}

    public XpEvent(Long userId, Integer amount, String reason) {
        this.userId = userId;
        this.amount = amount;
        this.reason = reason;
    }

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public Integer getAmount() { return amount; }
    public String getReason() { return reason; }
    public Instant getCreatedAt() { return createdAt; }
}
