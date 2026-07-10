package com.interviewace.gd.dto;

import java.time.Instant;

// No room reference on purpose: messages are only ever delivered in the
// context of a room (topic subscription or room detail), and the numeric
// room id is internal — rooms are addressed externally by room_code only.
public record GdMessageDto(
    Long id,
    Long fromUserId,
    String fromName,
    String body,
    Instant createdAt
) {}
