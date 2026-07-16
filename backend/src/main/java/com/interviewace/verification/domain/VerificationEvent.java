package com.interviewace.verification.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/** Append-only verification timeline entry (submitted → uploaded → … → approved). */
@Entity
@Table(name = "verification_event")
public class VerificationEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "professional_id", nullable = false)
    private Long professionalId;

    @Column(name = "request_id")
    private Long requestId;

    @Column(name = "event_type", nullable = false, length = 40)
    private String eventType;

    @Column(length = 400)
    private String detail;

    /** PROFESSIONAL | ADMIN | SYSTEM */
    @Column(nullable = false, length = 20)
    private String actor;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected VerificationEvent() {}

    public VerificationEvent(Long professionalId, Long requestId, String eventType, String detail, String actor) {
        this.professionalId = professionalId;
        this.requestId = requestId;
        this.eventType = eventType;
        this.detail = detail;
        this.actor = actor;
    }

    public Long getId() { return id; }
    public Long getProfessionalId() { return professionalId; }
    public Long getRequestId() { return requestId; }
    public String getEventType() { return eventType; }
    public String getDetail() { return detail; }
    public String getActor() { return actor; }
    public Instant getCreatedAt() { return createdAt; }
}
