package com.interviewace.payment.domain;

import com.interviewace.common.ApiException;

/**
 * Structured cause of a refund. Recorded on the payment, on every refund-history
 * row and in the audit trail so refunds can be reported on by cause instead of
 * grepping free-text reasons. The admin's own words go in the separate notes
 * field.
 */
public enum RefundReasonCode {

    PROFESSIONAL_NO_SHOW("Professional did not join the interview"),
    SESSION_CANCELLED("Session cancelled within the refund window"),
    TECHNICAL_FAILURE("Platform or technical failure prevented the interview"),
    DUPLICATE_PAYMENT("Duplicate or accidental payment"),
    SERVICE_NOT_DELIVERED("Interview did not take place as booked"),
    DISPUTE_RESOLVED("Refund agreed as the outcome of a dispute"),
    GOODWILL("Goodwill refund at the platform's discretion"),
    OTHER("Other — see notes");

    private final String label;

    RefundReasonCode(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    /** Parse an incoming code, rejecting anything unrecognised. */
    public static RefundReasonCode parse(String s) {
        if (s == null || s.isBlank()) {
            throw ApiException.badRequest("A refund reason is required");
        }
        try {
            return valueOf(s.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("Unknown refund reason: " + s);
        }
    }

    /** Human-readable one-liner combining the structured cause with optional notes. */
    public String describe(String notes) {
        return notes == null || notes.isBlank() ? label : label + " — " + notes.trim();
    }
}
