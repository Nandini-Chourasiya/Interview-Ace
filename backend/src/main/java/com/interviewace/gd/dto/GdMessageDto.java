package com.interviewace.gd.dto;

import java.time.Instant;

public record GdMessageDto(
    Long id,
    Long roomId,
    Long fromUserId,
    String fromName,
    String body,
    Instant createdAt
) {}
