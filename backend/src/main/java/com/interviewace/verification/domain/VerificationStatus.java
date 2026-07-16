package com.interviewace.verification.domain;

/**
 * Professional verification lifecycle. professional_profile.verified stays the
 * boolean gate used by listings/booking and is always kept in sync:
 * verified == (status == VERIFIED).
 */
public enum VerificationStatus {
    PENDING,                        // registered, never submitted for review
    UNDER_REVIEW,                   // submitted (or re-submitted) — in the admin queue
    ADDITIONAL_DOCUMENT_REQUIRED,   // admin asked for more proof
    VERIFIED,
    REJECTED,                       // may resubmit later
    SUSPENDED,                      // taken off the platform by an admin
    EXPIRED                         // verification lapsed — re-submit latest proof
}
