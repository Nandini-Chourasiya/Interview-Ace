package com.interviewace.payment.service;

/**
 * The payment provider refused or could not process a refund request.
 *
 * <p>Distinct from {@link com.interviewace.common.ApiException} on purpose: a
 * provider refusal is not an admin mistake, it is a business event that moves
 * the refund into the manual fallback workflow. Callers catch this to record the
 * failure and ask the candidate for a payout destination.
 */
public class RefundProviderException extends RuntimeException {

    public RefundProviderException(String message) {
        super(message);
    }

    public RefundProviderException(String message, Throwable cause) {
        super(message, cause);
    }
}
