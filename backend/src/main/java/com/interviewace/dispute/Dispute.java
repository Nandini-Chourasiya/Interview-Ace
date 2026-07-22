package com.interviewace.dispute;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/** A reported issue about a session, awaiting or having received an admin decision. */
@Entity
@Table(name = "dispute")
public class Dispute {

    public enum Status { OPEN, UNDER_REVIEW, RESOLVED, DISMISSED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "session_id")
    private Long sessionId;

    @Column(name = "raised_by_id", nullable = false)
    private Long raisedById;

    @Column(name = "against_id")
    private Long againstId;

    @Column(nullable = false, length = 2000)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.OPEN;

    @Column(length = 2000)
    private String resolution;

    @Column(name = "resolved_by_id")
    private Long resolvedById;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected Dispute() {}

    public Dispute(Long sessionId, Long raisedById, Long againstId, String reason) {
        this.sessionId = sessionId;
        this.raisedById = raisedById;
        this.againstId = againstId;
        this.reason = reason;
    }

    public Long getId() { return id; }
    public Long getSessionId() { return sessionId; }
    public Long getRaisedById() { return raisedById; }
    public Long getAgainstId() { return againstId; }
    public String getReason() { return reason; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public String getResolution() { return resolution; }
    public void setResolution(String resolution) { this.resolution = resolution; }
    public Long getResolvedById() { return resolvedById; }
    public void setResolvedById(Long resolvedById) { this.resolvedById = resolvedById; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
}
