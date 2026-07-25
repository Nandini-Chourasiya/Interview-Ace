package com.interviewace.refund.dto;

import java.time.Instant;

/** DTOs for refund destination details and refund history. */
public final class RefundDtos {

    private RefundDtos() {}

    /** Masked, safe-to-return view of a user's refund destination. */
    public record RefundDetailsDto(
        String method,              // ORIGINAL | UPI | BANK
        boolean configured,
        String upiMasked,           // e.g. na••••@okhdfc
        String bankAccountHolder,
        String bankAccountMasked,   // ••••••1234
        String bankIfsc,
        String bankName,
        Instant updatedAt
    ) {}

    /** User-supplied update to their refund destination. */
    public record RefundDetailsUpdateDto(
        String method,
        String upiId,
        String bankAccountHolder,
        String bankAccountNumber,
        String bankIfsc,
        String bankName
    ) {}

    /** Full (decrypted) refund details — returned only via an audited admin reveal. */
    public record RefundDetailsRevealDto(
        String method,
        String upiId,
        String bankAccountHolder,
        String bankAccountNumber,
        String bankIfsc,
        String bankName
    ) {}

    /** One refund-history event. */
    public record RefundHistoryDto(
        Long id,
        Long paymentId,
        Long userId,
        long amountPaise,
        String method,
        String reference,
        String status,
        String reason,
        String adminEmail,
        Instant createdAt
    ) {}
}
