package com.interviewace.payment.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

@Entity
@Table(name = "payment")
public class Payment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Guards concurrent status transitions (verify vs webhook) against lost writes.
    @Version
    @Column(nullable = false)
    private long version;

    @Column(name = "session_id")
    private Long sessionId;

    @Column(name = "payer_id", nullable = false)
    private Long payerId;

    @Column(name = "payee_id", nullable = false)
    private Long payeeId;

    @Column(name = "amount_paise", nullable = false)
    private Long amountPaise;

    @Column(nullable = false, length = 3)
    private String currency = "INR";

    @Column(name = "razorpay_order_id", length = 80)
    private String razorpayOrderId;

    @Column(name = "razorpay_payment_id", length = 80)
    private String razorpayPaymentId;

    @Column(name = "razorpay_signature", length = 200)
    private String razorpaySignature;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PaymentStatus status = PaymentStatus.PENDING;

    /** Razorpay-reported method (upi/card/netbanking/wallet), captured on webhook. */
    @Column(name = "payment_method", length = 40)
    private String paymentMethod;

    /** Exact time the payment first became SUCCESS (real completion time). */
    @Column(name = "paid_at")
    private Instant paidAt;

    /* ────────── refund workflow (see RefundState) ────────── */

    /**
     * Null for rows written before the refund workflow existed and by the
     * settlement/cancellation paths that set {@code status} directly — read it
     * through {@link #effectiveRefundState()}, never raw.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "refund_state", length = 30)
    private RefundState refundState;

    /** Provider refund id (rfnd_...). Unique — guards against a duplicate refund. */
    @Column(name = "razorpay_refund_id", length = 80)
    private String razorpayRefundId;

    @Enumerated(EnumType.STRING)
    @Column(name = "refund_reason_code", length = 40)
    private RefundReasonCode refundReasonCode;

    @Column(name = "refund_notes", length = 1000)
    private String refundNotes;

    @Column(name = "refund_failure_reason", length = 500)
    private String refundFailureReason;

    @Column(name = "refund_initiated_at")
    private Instant refundInitiatedAt;

    @Column(name = "refund_completed_at")
    private Instant refundCompletedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Long getId() { return id; }
    public Long getSessionId() { return sessionId; }
    public void setSessionId(Long sessionId) { this.sessionId = sessionId; }
    public Long getPayerId() { return payerId; }
    public void setPayerId(Long payerId) { this.payerId = payerId; }
    public Long getPayeeId() { return payeeId; }
    public void setPayeeId(Long payeeId) { this.payeeId = payeeId; }
    public Long getAmountPaise() { return amountPaise; }
    public void setAmountPaise(Long amountPaise) { this.amountPaise = amountPaise; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getRazorpayOrderId() { return razorpayOrderId; }
    public void setRazorpayOrderId(String razorpayOrderId) { this.razorpayOrderId = razorpayOrderId; }
    public String getRazorpayPaymentId() { return razorpayPaymentId; }
    public void setRazorpayPaymentId(String razorpayPaymentId) { this.razorpayPaymentId = razorpayPaymentId; }
    public String getRazorpaySignature() { return razorpaySignature; }
    public void setRazorpaySignature(String razorpaySignature) { this.razorpaySignature = razorpaySignature; }
    public PaymentStatus getStatus() { return status; }
    public void setStatus(PaymentStatus status) { this.status = status; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant paidAt) { this.paidAt = paidAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public RefundState getRefundState() { return refundState; }
    public void setRefundState(RefundState refundState) { this.refundState = refundState; }
    public String getRazorpayRefundId() { return razorpayRefundId; }
    public void setRazorpayRefundId(String v) { this.razorpayRefundId = v; }
    public RefundReasonCode getRefundReasonCode() { return refundReasonCode; }
    public void setRefundReasonCode(RefundReasonCode v) { this.refundReasonCode = v; }
    public String getRefundNotes() { return refundNotes; }
    public void setRefundNotes(String v) { this.refundNotes = v; }
    public String getRefundFailureReason() { return refundFailureReason; }
    public void setRefundFailureReason(String v) { this.refundFailureReason = v; }
    public Instant getRefundInitiatedAt() { return refundInitiatedAt; }
    public void setRefundInitiatedAt(Instant v) { this.refundInitiatedAt = v; }
    public Instant getRefundCompletedAt() { return refundCompletedAt; }
    public void setRefundCompletedAt(Instant v) { this.refundCompletedAt = v; }

    /**
     * Refund state with a fallback derived from {@link #status}. Settlement,
     * session-cancellation and pre-workflow rows set the payment status directly
     * without a refund state; treating REFUND_PENDING as APPROVED lets those
     * refunds flow into this workflow with no change to those modules.
     */
    public RefundState effectiveRefundState() {
        if (refundState != null) return refundState;
        return switch (status) {
            case REFUNDED -> RefundState.COMPLETED;
            case REFUND_PENDING -> RefundState.APPROVED;
            default -> RefundState.NONE;
        };
    }
}
