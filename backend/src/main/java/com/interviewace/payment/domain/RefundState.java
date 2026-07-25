package com.interviewace.payment.domain;

/**
 * Fine-grained refund workflow state, tracked alongside (not instead of)
 * {@link PaymentStatus}. Payment status remains the coarse money state so every
 * existing settlement/earnings query is unaffected; this enum drives the admin
 * console, the candidate tracker and the manual fallback.
 *
 * <pre>
 *   NONE → APPROVED → PROCESSING → COMPLETED
 *                  ↘  FAILED → AWAITING_CANDIDATE_DETAILS → MANUAL_PENDING → COMPLETED
 * </pre>
 */
public enum RefundState {

    /** No refund decided. */
    NONE,

    /** Admin (or policy) approved a refund; nothing sent to the provider yet. */
    APPROVED,

    /**
     * Provider accepted the refund request but has not confirmed it. The webhook
     * is the source of truth — a refund is NEVER completed off the API response
     * alone, because the provider can still fail it asynchronously.
     */
    PROCESSING,

    /** Provider (or manual transfer) confirmed the money went back. Terminal. */
    COMPLETED,

    /** Provider rejected or failed the refund. Awaiting an admin decision. */
    FAILED,

    /**
     * Automatic refund is impossible — the candidate has been asked for a UPI id
     * or bank account. This is the only state in which we ask a user for
     * financial details at all.
     */
    AWAITING_CANDIDATE_DETAILS,

    /** Candidate supplied details; admin still has to make the transfer. */
    MANUAL_PENDING;

    /** True once no further action can change the refund. */
    public boolean isTerminal() {
        return this == COMPLETED;
    }

    /** True while the refund is with the provider and we are awaiting webhook confirmation. */
    public boolean isInFlight() {
        return this == PROCESSING;
    }

    /**
     * States from which an automatic provider refund may be attempted. Notably
     * NOT {@link #PROCESSING} (already in flight — attempting again is exactly
     * the duplicate refund we must prevent) and not {@link #COMPLETED}. A retry
     * from the manual-fallback states is allowed: the original failure may have
     * been a transient provider outage.
     */
    public boolean canProcessAutomatically() {
        return this == APPROVED || this == FAILED
            || this == AWAITING_CANDIDATE_DETAILS || this == MANUAL_PENDING;
    }

    /**
     * States from which an admin may record a manual transfer. Excluding
     * {@link #PROCESSING} is what stops a candidate being paid twice — once by
     * the provider and once by hand — while the provider refund is still open.
     */
    public boolean canCompleteManually() {
        return this == APPROVED || this == FAILED
            || this == AWAITING_CANDIDATE_DETAILS || this == MANUAL_PENDING;
    }

    /** States from which a refund decision can still be reversed. */
    public boolean canReject() {
        return this != PROCESSING && this != COMPLETED && this != NONE;
    }

    /** The coarse {@link PaymentStatus} that corresponds to this refund state. */
    public PaymentStatus toPaymentStatus(PaymentStatus current) {
        return switch (this) {
            case NONE -> current;
            case COMPLETED -> PaymentStatus.REFUNDED;
            default -> PaymentStatus.REFUND_PENDING;
        };
    }
}
