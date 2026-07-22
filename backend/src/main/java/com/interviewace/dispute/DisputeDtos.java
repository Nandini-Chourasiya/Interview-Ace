package com.interviewace.dispute;

import java.time.Instant;

/** DTOs for the dispute surfaces (user-raised + admin review). */
public final class DisputeDtos {

    private DisputeDtos() {}

    public record RaiseRequest(Long sessionId, String reason) {}

    /** One row in a dispute list. */
    public record Row(
        Long id,
        Long sessionId,
        String raisedByName,
        String againstName,
        String reason,
        String status,
        Instant createdAt,
        Instant resolvedAt
    ) {}

    /** Full admin view with the evidence needed to decide. */
    public record Detail(
        Long id,
        Long sessionId,
        String raisedByName,
        String raisedByRole,
        String againstName,
        String reason,
        String status,
        String resolution,
        Instant createdAt,
        Instant resolvedAt,
        // session + money + attendance context
        String sessionDomain,
        String sessionStatus,
        Integer durationMin,
        Instant scheduledAt,
        String paymentStatus,
        Integer devAttendanceSec,
        Integer proAttendanceSec
    ) {}
}
