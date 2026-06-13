package com.interviewace.payment.dto;

public record PaymentIntentResponse(
    Long paymentId,
    String razorpayOrderId,
    String razorpayKeyId,
    Long amountPaise,
    String currency,
    boolean liveMode
) {}
