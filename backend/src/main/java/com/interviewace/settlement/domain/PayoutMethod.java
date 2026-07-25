package com.interviewace.settlement.domain;

import com.interviewace.common.ApiException;

/**
 * The rail an admin used to transfer a professional's payout by hand.
 *
 * <p>Payouts are intentionally manual — this records what happened, it does not
 * trigger anything. Constraining it to an enum (rather than free text) is what
 * makes a UTR reconcilable against the right bank statement.
 */
public enum PayoutMethod {

    UPI("UPI"),
    NEFT("NEFT"),
    IMPS("IMPS"),
    BANK_TRANSFER("Bank transfer");

    private final String label;

    PayoutMethod(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    /** Parse an incoming method, rejecting anything unrecognised. */
    public static PayoutMethod parse(String s) {
        if (s == null || s.isBlank()) {
            throw ApiException.badRequest("A payout method is required (UPI, NEFT, IMPS or bank transfer)");
        }
        try {
            return valueOf(s.trim().toUpperCase().replace(' ', '_'));
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("Unknown payout method: " + s);
        }
    }
}
