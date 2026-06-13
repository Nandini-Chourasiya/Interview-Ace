package com.interviewace.session.dto;

import java.time.Instant;

public record ChatMessage(
    Long fromUserId,
    String fromName,
    String body,
    Instant sentAt
) {}
