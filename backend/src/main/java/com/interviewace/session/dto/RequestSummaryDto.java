package com.interviewace.session.dto;

import com.interviewace.session.domain.RequestStatus;

import java.time.Instant;
import java.util.List;

public record RequestSummaryDto(
    Long id,
    Long developerId,
    String developerName,
    String developerAvatarUrl,
    Long professionalId,
    String professionalName,
    String professionalAvatarUrl,
    String domain,
    Integer durationMin,
    String message,
    RequestStatus status,
    List<Instant> proposedSlots,
    Instant chosenSlot,
    Instant createdAt,
    Instant decidedAt
) {}
