package com.interviewace.gd.dto;

import java.time.Instant;

/** One row of the user's group-discussion history (for My Sessions). */
public record GdHistoryDto(
    String roomCode,
    String topic,
    String category,
    String roomStatus,
    Instant joinedAt,
    Instant leftAt,
    Instant endedAt,
    Integer xpEarned,
    boolean stillIn
) {}
