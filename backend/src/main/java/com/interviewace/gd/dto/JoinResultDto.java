package com.interviewace.gd.dto;

public record JoinResultDto(
    Long roomId,
    boolean newlyCreated,
    GdRoomDetailDto room
) {}
