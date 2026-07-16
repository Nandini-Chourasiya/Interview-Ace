package com.interviewace.payment.dto;

/**
 * Professional earnings summary. Since the settlement system, every figure is
 * derived from settlement rows (escrow model) — a captured payment only counts
 * as earnings once its session completed and produced an eligible settlement,
 * and only counts as paid once an admin recorded the transfer (UTR).
 *
 * All net figures are after the platform commission.
 */
public record EarningsDto(
    Long totalEarnedPaise,     // net across all eligible settlements (pending + paid)
    Long pendingPayoutPaise,   // net not yet paid out (pending / approved / on hold)
    Long thisMonthPaise,       // net earned this month
    Long lastMonthPaise,       // net earned last month
    Integer totalSessions,     // eligible settlements
    Long grossPaise,           // what developers paid, before commission
    Long commissionPaise,      // platform's cut across eligible settlements
    Long paidOutPaise          // net already transferred (settlement = PAID)
) {}
