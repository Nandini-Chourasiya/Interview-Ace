package com.interviewace.settlement.dto;

import java.time.Instant;
import java.util.List;

/**
 * Admin-only settlement detail: the queue row plus attendance intervals and the
 * professional's payout destination. Never returned to non-admin callers.
 */
public record SettlementDetailDto(
    SettlementDto settlement,
    Instant scheduledAt,
    Instant startedAt,
    Instant endedAt,
    List<AttendanceIntervalDto> devIntervals,
    List<AttendanceIntervalDto> proIntervals,
    int devAttendanceSec,
    int proAttendanceSec,
    PayoutDetailsDto payout
) {
    public record AttendanceIntervalDto(Instant joinedAt, Instant leftAt) {}

    public record PayoutDetailsDto(
        String preferredMethod,
        String upiId,
        String bankAccountNumber,
        String bankIfsc,
        String accountHolderName,
        boolean payoutVerified
    ) {}
}
