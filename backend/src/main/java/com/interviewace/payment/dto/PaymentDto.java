package com.interviewace.payment.dto;

import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;

import java.time.Instant;

public record PaymentDto(
    Long id,
    Long sessionId,
    Long payerId,
    Long payeeId,
    Long amountPaise,
    String currency,
    PaymentStatus status,
    String razorpayOrderId,
    String razorpayPaymentId,
    Instant createdAt,
    Instant updatedAt,
    String payeeName
) {
    public static PaymentDto from(Payment p) {
        return from(p, null);
    }

    /** payeeName lets the payer's history show who they paid (null when unknown). */
    public static PaymentDto from(Payment p, String payeeName) {
        return new PaymentDto(
            p.getId(), p.getSessionId(), p.getPayerId(), p.getPayeeId(),
            p.getAmountPaise(), p.getCurrency(), p.getStatus(),
            p.getRazorpayOrderId(), p.getRazorpayPaymentId(),
            p.getCreatedAt(), p.getUpdatedAt(), payeeName
        );
    }
}
