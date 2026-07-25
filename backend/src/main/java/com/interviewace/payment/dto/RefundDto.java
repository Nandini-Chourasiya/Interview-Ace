package com.interviewace.payment.dto;

import java.time.Instant;

/**
 * A refund as seen by the admin refund console. Refunds are payment rows that
 * moved to REFUND_PENDING (decided, transfer not yet done) or REFUNDED
 * (completed); {@code reference} is the Razorpay payment/order id.
 */
public record RefundDto(
    Long paymentId,
    Long sessionId,
    Long payerId,
    String payerName,
    Long payeeId,
    String payeeName,
    Long amountPaise,
    String status,
    String reference,
    Instant createdAt,
    Instant updatedAt,
    /** Fine-grained workflow state — see {@code RefundState}. */
    String refundState,
    /** Provider refund id, once one exists. */
    String providerRefundId,
    /** Structured cause of the refund. */
    String reasonCode,
    String notes,
    /** Why an automatic refund could not be completed, when applicable. */
    String failureReason,
    Instant refundInitiatedAt,
    Instant refundCompletedAt
) {}
