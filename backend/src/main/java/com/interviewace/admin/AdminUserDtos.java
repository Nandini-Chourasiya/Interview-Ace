package com.interviewace.admin;

import java.time.Instant;
import java.util.List;

/** DTOs for admin user management (both developers and professionals). */
public final class AdminUserDtos {

    private AdminUserDtos() {}

    /** One row in the admin user directory. */
    public record UserRow(
        Long id,
        String name,
        String email,
        String role,
        String avatarUrl,
        boolean emailVerified,
        boolean suspended,
        Instant createdAt
    ) {}

    /** A session in a user's interview history. */
    public record SessionRow(
        Long id,
        String type,
        String status,
        String domain,
        Integer durationMin,
        String counterpart,
        Instant scheduledAt
    ) {}

    /** Full admin view of one user: account, role profile, and recent activity. */
    public record UserDetail(
        Long id,
        String name,
        String email,
        String role,
        String avatarUrl,
        boolean emailVerified,
        boolean suspended,
        Instant pausedUntil,
        Instant createdAt,
        // developer summary (null for non-developers)
        Integer xp,
        Integer streakDays,
        Integer totalSessions,
        String resumeUrl,
        String domain,
        // professional summary (null for non-professionals)
        String company,
        String headline,
        String verificationStatus,
        Long hourlyRatePaise,
        Boolean verified,
        Boolean payoutVerified,
        // recent interview history (both roles)
        List<SessionRow> recentSessions
    ) {}
}
