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
    Instant updatedAt
) {}
