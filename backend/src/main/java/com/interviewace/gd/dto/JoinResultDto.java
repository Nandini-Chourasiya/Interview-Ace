package com.interviewace.gd.dto;

public record JoinResultDto(
    String roomCode,
    boolean newlyCreated,
    GdRoomDetailDto room
) {}
