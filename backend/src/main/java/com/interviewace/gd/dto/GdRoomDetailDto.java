package com.interviewace.gd.dto;

import com.interviewace.gd.domain.RoomStatus;

import java.time.Instant;
import java.util.List;

public record GdRoomDetailDto(
    String code,
    String topic,
    String category,
    RoomStatus status,
    int maxMembers,
    int durationSec,
    int xpReward,
    Long hostId,
    Instant startedAt,
    Instant endsAt,
    Long secondsRemaining,
    List<GdParticipantDto> participants,
    List<GdMessageDto> recentMessages
) {}
