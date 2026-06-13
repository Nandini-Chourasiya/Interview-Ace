package com.interviewace.session.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

@Entity
@Table(name = "session_request")
public class SessionRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "developer_id", nullable = false)
    private Long developerId;

    @Column(name = "professional_id", nullable = false)
    private Long professionalId;

    @Column(nullable = false, length = 40)
    private String domain;

    @Column(name = "duration_min", nullable = false)
    private Integer durationMin = 45;

    @Column(length = 1000)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RequestStatus status = RequestStatus.PENDING;

    /** Comma-separated ISO instants the developer proposed. */
    @Column(name = "proposed_slots", length = 500)
    private String proposedSlots;

    @Column(name = "chosen_slot")
    private Instant chosenSlot;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "decided_at")
    private Instant decidedAt;

    public Long getId() { return id; }
    public Long getDeveloperId() { return developerId; }
    public void setDeveloperId(Long developerId) { this.developerId = developerId; }
    public Long getProfessionalId() { return professionalId; }
    public void setProfessionalId(Long professionalId) { this.professionalId = professionalId; }
    public String getDomain() { return domain; }
    public void setDomain(String domain) { this.domain = domain; }
    public Integer getDurationMin() { return durationMin; }
    public void setDurationMin(Integer durationMin) { this.durationMin = durationMin; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public RequestStatus getStatus() { return status; }
    public void setStatus(RequestStatus status) { this.status = status; }
    public String getProposedSlots() { return proposedSlots; }
    public void setProposedSlots(String proposedSlots) { this.proposedSlots = proposedSlots; }
    public Instant getChosenSlot() { return chosenSlot; }
    public void setChosenSlot(Instant chosenSlot) { this.chosenSlot = chosenSlot; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }
}
