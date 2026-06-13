package com.interviewace.session.dto;

import java.time.Instant;

public record ReviewDto(
    Long id,
    Long sessionId,
    Long raterId,
    String raterName,
    String raterAvatarUrl,
    Long rateeId,
    Integer rating,
    String body,
    Instant createdAt
) {}
