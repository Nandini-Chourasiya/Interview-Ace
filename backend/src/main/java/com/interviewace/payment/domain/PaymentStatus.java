package com.interviewace.payment.domain;

public enum PaymentStatus {
    PENDING,       // order created, awaiting capture
    AUTHORIZED,    // payment authorized but not captured
    SUCCESS,       // captured
    FAILED,
    REFUNDED,
    CANCELLED
}
