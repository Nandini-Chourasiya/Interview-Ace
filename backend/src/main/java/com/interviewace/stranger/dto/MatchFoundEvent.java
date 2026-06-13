package com.interviewace.stranger.dto;

public record MatchFoundEvent(
    Long sessionId,
    String roomCode,
    String domain,
    Long opponentUserId,
    String opponentName,
    String opponentAvatarUrl
) {}
