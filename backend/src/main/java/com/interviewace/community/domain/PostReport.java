package com.interviewace.community.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/** A report of a community post or comment, awaiting moderation. */
@Entity
@Table(name = "post_report")
public class PostReport {

    public enum Status { OPEN, ACTIONED, DISMISSED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "post_id")
    private Long postId;

    @Column(name = "comment_id")
    private Long commentId;

    @Column(name = "reporter_id", nullable = false)
    private Long reporterId;

    @Column(nullable = false, length = 1000)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.OPEN;

    @Column(name = "resolved_by_id")
    private Long resolvedById;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected PostReport() {}

    public PostReport(Long postId, Long commentId, Long reporterId, String reason) {
        this.postId = postId;
        this.commentId = commentId;
        this.reporterId = reporterId;
        this.reason = reason;
    }

    public Long getId() { return id; }
    public Long getPostId() { return postId; }
    public Long getCommentId() { return commentId; }
    public Long getReporterId() { return reporterId; }
    public String getReason() { return reason; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public Long getResolvedById() { return resolvedById; }
    public void setResolvedById(Long resolvedById) { this.resolvedById = resolvedById; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
}
