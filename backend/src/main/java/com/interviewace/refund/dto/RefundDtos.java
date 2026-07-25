package com.interviewace.refund.dto;

import java.time.Instant;
import java.util.List;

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
        String reasonCode,
        String adminEmail,
        Instant createdAt
    ) {}

    /**
     * A candidate's own view of one of their refunds. Deliberately free of any
     * provider identifiers or internal reasoning — just enough to answer "where
     * is my money and do I need to do anything?".
     */
    public record MyRefundDto(
        Long paymentId,
        Long sessionId,
        long amountPaise,
        String state,               // RefundState
        String statusLabel,         // human-readable, safe to render directly
        String reference,           // our own refund reference (e.g. IA-REF-42)
        boolean actionRequired,     // candidate must submit payout details
        String failureReason,       // plain-language explanation when relevant
        Instant approvedAt,
        Instant completedAt,
        Instant updatedAt
    ) {}

    /**
     * Whether this user needs to supply refund details right now. Drives the
     * on-demand refund-details form — when {@code required} is false, we never
     * ask for financial information at all.
     */
    public record RefundActionRequiredDto(
        boolean required,
        List<MyRefundDto> refunds
    ) {}
}
