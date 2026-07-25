package com.interviewace.settlement.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * What InterviewAce owes a professional for one completed, paid session.
 * Created automatically when the session completes; the developer's payment
 * stays in the platform Razorpay account ("held") until an admin approves and
 * records the manual transfer here (UTR). net = gross - commission.
 */
@Entity
@Table(name = "settlement")
public class Settlement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Guards concurrent admin actions (two approvals / two mark-paids) — the
    // second overlapping transaction fails instead of silently overwriting.
    @Version
    @Column(nullable = false)
    private long version;

    @Column(name = "session_id", nullable = false, unique = true)
    private Long sessionId;

    @Column(name = "payment_id", nullable = false)
    private Long paymentId;

    @Column(name = "professional_id", nullable = false)
    private Long professionalId;

    @Column(name = "developer_id", nullable = false)
    private Long developerId;

    @Column(name = "gross_paise", nullable = false)
    private Long grossPaise;

    @Column(name = "commission_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal commissionPct;

    @Column(name = "commission_paise", nullable = false)
    private Long commissionPaise;

    @Column(name = "net_paise", nullable = false)
    private Long netPaise;

    @Column(name = "dev_attendance_sec", nullable = false)
    private int devAttendanceSec;

    @Column(name = "pro_attendance_sec", nullable = false)
    private int proAttendanceSec;

    @Column(name = "dev_attendance_pct", nullable = false)
    private int devAttendancePct;

    @Column(name = "pro_attendance_pct", nullable = false)
    private int proAttendancePct;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private SettlementStatus status = SettlementStatus.PENDING_ADMIN_APPROVAL;

    @Column(length = 500)
    private String note;

    @Column(length = 60)
    private String utr;

    /** How the transfer was made. Null only on settlements paid before this was recorded. */
    @Enumerated(EnumType.STRING)
    @Column(name = "payout_method", length = 20)
    private PayoutMethod payoutMethod;

    @Column(name = "paid_at")
    private Instant paidAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Long getId() { return id; }
    public Long getSessionId() { return sessionId; }
    public void setSessionId(Long sessionId) { this.sessionId = sessionId; }
    public Long getPaymentId() { return paymentId; }
    public void setPaymentId(Long paymentId) { this.paymentId = paymentId; }
    public Long getProfessionalId() { return professionalId; }
    public void setProfessionalId(Long professionalId) { this.professionalId = professionalId; }
    public Long getDeveloperId() { return developerId; }
    public void setDeveloperId(Long developerId) { this.developerId = developerId; }
    public Long getGrossPaise() { return grossPaise; }
    public void setGrossPaise(Long grossPaise) { this.grossPaise = grossPaise; }
    public BigDecimal getCommissionPct() { return commissionPct; }
    public void setCommissionPct(BigDecimal commissionPct) { this.commissionPct = commissionPct; }
    public Long getCommissionPaise() { return commissionPaise; }
    public void setCommissionPaise(Long commissionPaise) { this.commissionPaise = commissionPaise; }
    public Long getNetPaise() { return netPaise; }
    public void setNetPaise(Long netPaise) { this.netPaise = netPaise; }
    public int getDevAttendanceSec() { return devAttendanceSec; }
    public void setDevAttendanceSec(int devAttendanceSec) { this.devAttendanceSec = devAttendanceSec; }
    public int getProAttendanceSec() { return proAttendanceSec; }
    public void setProAttendanceSec(int proAttendanceSec) { this.proAttendanceSec = proAttendanceSec; }
    public int getDevAttendancePct() { return devAttendancePct; }
    public void setDevAttendancePct(int devAttendancePct) { this.devAttendancePct = devAttendancePct; }
    public int getProAttendancePct() { return proAttendancePct; }
    public void setProAttendancePct(int proAttendancePct) { this.proAttendancePct = proAttendancePct; }
    public SettlementStatus getStatus() { return status; }
    public void setStatus(SettlementStatus status) { this.status = status; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getUtr() { return utr; }
    public void setUtr(String utr) { this.utr = utr; }
    public PayoutMethod getPayoutMethod() { return payoutMethod; }
    public void setPayoutMethod(PayoutMethod payoutMethod) { this.payoutMethod = payoutMethod; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant paidAt) { this.paidAt = paidAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
