package com.interviewace.attendance.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * One continuous presence interval of one participant in a live session room.
 * Joining opens an interval, heartbeats advance {@code lastSeenAt}, leaving
 * closes it ({@code leftAt}). A reconnect opens a NEW interval — the gap in
 * between is simply not counted as attendance, which is exactly the grace
 * semantics we want (a 2-minute drop costs 2 minutes, never the session).
 */
@Entity
@Table(name = "session_attendance")
public class SessionAttendance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "session_id", nullable = false)
    private Long sessionId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "joined_at", nullable = false)
    private Instant joinedAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Column(name = "left_at")
    private Instant leftAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected SessionAttendance() {}

    public SessionAttendance(Long sessionId, Long userId, Instant joinedAt) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.joinedAt = joinedAt;
        this.lastSeenAt = joinedAt;
    }

    public Long getId() { return id; }
    public Long getSessionId() { return sessionId; }
    public Long getUserId() { return userId; }
    public Instant getJoinedAt() { return joinedAt; }
    public Instant getLastSeenAt() { return lastSeenAt; }
    public void setLastSeenAt(Instant lastSeenAt) { this.lastSeenAt = lastSeenAt; }
    public Instant getLeftAt() { return leftAt; }
    public void setLeftAt(Instant leftAt) { this.leftAt = leftAt; }
}
