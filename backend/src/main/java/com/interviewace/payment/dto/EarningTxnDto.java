package com.interviewace.payment.dto;

import java.time.Instant;

/**
 * One row in the professional's "Recent earnings" table — payment enriched with
 * the counterpart developer's name, the session domain and duration.
 */
public record EarningTxnDto(
    Long paymentId,
    Long sessionId,
    String developerName,
    String domain,
    Integer durationMin,
    Long amountPaise,
    String status,
    Instant date
) {}
