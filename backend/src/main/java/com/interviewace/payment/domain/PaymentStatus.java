package com.interviewace.payment.domain;

public enum PaymentStatus {
    PENDING,        // order created, awaiting capture
    AUTHORIZED,     // payment authorized but not captured
    SUCCESS,        // captured — money held in the platform account until settlement
    FAILED,
    REFUND_PENDING, // admin decided to refund; manual transfer not done yet
    REFUNDED,
    CANCELLED
}
