package com.interviewace.refund.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * A first-class business record of a refund event for a payment (initiated,
 * completed, rejected, or manually issued). Separate from the audit log so
 * refunds can be reported and reconciled as domain data. Append-only.
 */
@Entity
@Table(name = "refund_history")
public class RefundHistory {

    /**
     * INITIATED         refund approved / requested
     * PROCESSING        sent to the payment provider, awaiting webhook confirmation
     * COMPLETED         money confirmed back with the candidate (terminal)
     * FAILED            provider refused or could not process it
     * AWAITING_DETAILS  candidate asked for a payout destination (manual fallback)
     * DETAILS_SUBMITTED candidate supplied details; admin to transfer
     * MANUAL            manual transfer path (legacy marker, kept for old rows)
     * REJECTED          admin decided against the refund
     */
    public enum Status {
        INITIATED, PROCESSING, COMPLETED, FAILED,
        AWAITING_DETAILS, DETAILS_SUBMITTED, MANUAL, REJECTED
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "payment_id", nullable = false)
    private Long paymentId;

    /** Refund recipient (the candidate/developer). */
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "amount_paise", nullable = false)
    private long amountPaise;

    @Column(length = 40)
    private String method;

    @Column(length = 120)
    private String reference;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Status status;

    @Column(length = 500)
    private String reason;

    /** Structured cause ({@code RefundReasonCode}), so refunds report by cause. */
    @Column(name = "reason_code", length = 40)
    private String reasonCode;

    @Column(name = "admin_id")
    private Long adminId;

    @Column(name = "admin_email", length = 320)
    private String adminEmail;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public RefundHistory() {}

    public Long getId() { return id; }
    public Long getPaymentId() { return paymentId; }
    public void setPaymentId(Long paymentId) { this.paymentId = paymentId; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public long getAmountPaise() { return amountPaise; }
    public void setAmountPaise(long amountPaise) { this.amountPaise = amountPaise; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public String getReference() { return reference; }
    public void setReference(String reference) { this.reference = reference; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getReasonCode() { return reasonCode; }
    public void setReasonCode(String reasonCode) { this.reasonCode = reasonCode; }
    public Long getAdminId() { return adminId; }
    public void setAdminId(Long adminId) { this.adminId = adminId; }
    public String getAdminEmail() { return adminEmail; }
    public void setAdminEmail(String adminEmail) { this.adminEmail = adminEmail; }
    public Instant getCreatedAt() { return createdAt; }
}
