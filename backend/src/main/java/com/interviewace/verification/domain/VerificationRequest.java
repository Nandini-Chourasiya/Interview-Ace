package com.interviewace.verification.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * One review cycle. History is never overwritten — every submission (and every
 * re-review triggered by a company change or expiry) is a new row, so the
 * admin sees "request #1 rejected → #2 rejected → #3 verified".
 */
@Entity
@Table(name = "verification_request")
public class VerificationRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "professional_id", nullable = false)
    private Long professionalId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private VerificationStatus status = VerificationStatus.UNDER_REVIEW;

    @Column(length = 120)
    private String company;

    /** Decision reason — the professional sees this. */
    @Column(length = 500)
    private String reason;

    /** Admin-only note — never serialized to the professional. */
    @Column(name = "internal_note", length = 1000)
    private String internalNote;

    /** Future AI pre-screen (advisory risk score 0–100; an admin always decides). */
    @Column(name = "risk_score")
    private Integer riskScore;

    @CreationTimestamp
    @Column(name = "submitted_at", nullable = false, updatable = false)
    private Instant submittedAt;

    @Column(name = "decided_at")
    private Instant decidedAt;

    protected VerificationRequest() {}

    public VerificationRequest(Long professionalId, String company) {
        this.professionalId = professionalId;
        this.company = company;
    }

    public Long getId() { return id; }
    public Long getProfessionalId() { return professionalId; }
    public VerificationStatus getStatus() { return status; }
    public void setStatus(VerificationStatus status) { this.status = status; }
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = company; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getInternalNote() { return internalNote; }
    public void setInternalNote(String internalNote) { this.internalNote = internalNote; }
    public Integer getRiskScore() { return riskScore; }
    public void setRiskScore(Integer riskScore) { this.riskScore = riskScore; }
    public Instant getSubmittedAt() { return submittedAt; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }
}
