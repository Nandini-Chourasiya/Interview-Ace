package com.interviewace.gd.dto;

import com.interviewace.gd.domain.RoomStatus;

import java.time.Instant;

public record GdRoomDto(
    String code,
    String topic,
    String category,
    RoomStatus status,
    int members,
    int maxMembers,
    int durationSec,
    int xpReward,
    Long hostId,
    Instant startedAt,
    Instant endsAt,
    Instant createdAt
) {}
