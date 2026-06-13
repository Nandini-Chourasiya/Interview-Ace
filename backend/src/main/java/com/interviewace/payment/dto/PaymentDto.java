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
    Instant updatedAt
) {
    public static PaymentDto from(Payment p) {
        return new PaymentDto(
            p.getId(), p.getSessionId(), p.getPayerId(), p.getPayeeId(),
            p.getAmountPaise(), p.getCurrency(), p.getStatus(),
            p.getRazorpayOrderId(), p.getRazorpayPaymentId(),
            p.getCreatedAt(), p.getUpdatedAt()
        );
    }
}
