package com.interviewace.session.dto;

import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;

import java.time.Instant;

public record SessionDto(
    Long id,
    SessionType sessionType,
    SessionStatus status,
    Long developerId,
    String developerName,
    String developerAvatarUrl,
    Long professionalId,
    String professionalName,
    String professionalAvatarUrl,
    Long strangerOpponentId,
    String strangerOpponentName,
    String strangerOpponentAvatarUrl,
    String domain,
    String targetLevel,
    String mode,
    boolean cameraEnabled,
    Instant scheduledAt,
    Instant startedAt,
    Instant endedAt,
    String roomCode,
    Integer durationMin,
    Integer hourlyRatePaise,
    Long amountPaise,
    String paymentStatus   // NONE | PENDING | PAID — for professional sessions
) {}
