package com.interviewace.settlement.dto;

/** Admin finance overview — all figures derived from payment/settlement rows. */
public record FinanceAnalyticsDto(
    long todayRevenuePaise,          // payments captured today (IST)
    long monthRevenuePaise,          // payments captured this month (IST)
    long pendingSettlementCount,     // waiting on admin (incl. approved-not-paid, on-hold)
    long pendingSettlementNetPaise,
    long paidSettlementCount,
    long paidOutNetPaise,
    long platformCommissionPaise,    // commission on PAID settlements (realised revenue)
    long refundPendingCount,
    long refundPendingPaise,
    long refundedCount,
    long refundedPaise,
    long noShowCount,                // settlements NOT_ELIGIBLE (professional no-show)
    long completedProSessions,
    long cancelledProSessions
) {}
