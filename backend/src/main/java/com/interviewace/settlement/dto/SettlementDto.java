package com.interviewace.settlement.dto;

import com.interviewace.settlement.domain.Settlement;

import java.time.Instant;

/** One settlement row — admin queue and the professional's payout history. */
public record SettlementDto(
    Long id,
    Long sessionId,
    Long professionalId,
    String professionalName,
    Long developerId,
    String developerName,
    String domain,
    Integer durationMin,
    Long grossPaise,
    java.math.BigDecimal commissionPct,
    Long commissionPaise,
    Long netPaise,
    int devAttendancePct,
    int proAttendancePct,
    String status,
    String note,
    String utr,
    /** How the payout was transferred (UPI/NEFT/IMPS/BANK_TRANSFER); null on pre-tracking rows. */
    String payoutMethod,
    Instant paidAt,
    Instant createdAt
) {
    public static SettlementDto of(Settlement s, String proName, String devName,
                                   String domain, Integer durationMin) {
        return new SettlementDto(
            s.getId(), s.getSessionId(),
            s.getProfessionalId(), proName,
            s.getDeveloperId(), devName,
            domain, durationMin,
            s.getGrossPaise(), s.getCommissionPct(), s.getCommissionPaise(), s.getNetPaise(),
            s.getDevAttendancePct(), s.getProAttendancePct(),
            s.getStatus().name(), s.getNote(), s.getUtr(),
            s.getPayoutMethod() == null ? null : s.getPayoutMethod().name(),
            s.getPaidAt(), s.getCreatedAt()
        );
    }
}
