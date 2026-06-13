package com.interviewace.gd.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record CreateRoomDto(
    @Size(max = 300) String topic,
    @Size(max = 40) String category,
    @Min(2) @Max(20) Integer maxMembers,
    @Min(300) @Max(3600) Integer durationSec
) {}
