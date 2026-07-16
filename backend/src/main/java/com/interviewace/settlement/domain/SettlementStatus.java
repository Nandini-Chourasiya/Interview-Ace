package com.interviewace.settlement.domain;

/**
 * Lifecycle of a professional-session settlement.
 *
 *  NOT_ELIGIBLE            created for the record but not payable (e.g. the
 *                          professional never attended — developer is refunded)
 *  PENDING_ADMIN_APPROVAL  attendance verified, waiting in the admin queue
 *  ON_HOLD                 needs investigation (low attendance / dispute)
 *  APPROVED                admin approved — awaiting the manual transfer
 *  PAID                    money transferred; UTR recorded
 *  FAILED                  rejected by an admin (optionally with a refund)
 */
public enum SettlementStatus {
    NOT_ELIGIBLE,
    PENDING_ADMIN_APPROVAL,
    ON_HOLD,
    APPROVED,
    PAID,
    FAILED
}
