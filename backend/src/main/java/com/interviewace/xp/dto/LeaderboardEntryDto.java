package com.interviewace.xp.dto;

public record LeaderboardEntryDto(
    int rank,
    Long userId,
    String name,
    String avatarUrl,
    Integer xp,
    Integer level,
    Integer totalSessions,
    Integer streakDays,
    String domain,
    boolean self
) {}
