package com.interviewace.payment.dto;

public record EarningsDto(
    Long totalEarnedPaise,
    Long pendingPayoutPaise,
    Long thisMonthPaise,
    Long lastMonthPaise,
    Integer totalSessions
) {}
