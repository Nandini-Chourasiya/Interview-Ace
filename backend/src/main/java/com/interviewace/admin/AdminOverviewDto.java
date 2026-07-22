package com.interviewace.admin;

/**
 * Platform-health snapshot for the admin dashboard overview. Covers user and
 * session counts only — revenue, settlement, refund and verification figures
 * are served by the existing finance ({@code /api/admin/finance/analytics}) and
 * verification ({@code /api/admin/verification/analytics}) analytics endpoints,
 * which the overview screen composes alongside this.
 */
public record AdminOverviewDto(
    long totalUsers,
    long developers,
    long professionals,
    long admins,
    long verifiedProfessionals,
    long totalSessions,
    long activeSessions,
    long scheduledSessions,
    long completedSessions,
    long cancelledSessions
) {}
