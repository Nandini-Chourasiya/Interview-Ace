package com.interviewace.gd.dto;

public record GdParticipantDto(
    Long userId,
    String name,
    String avatarUrl,
    String initials,
    String color,
    boolean micOn,
    boolean camOn,
    boolean isSelf
) {}
