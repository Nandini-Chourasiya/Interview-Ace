package com.interviewace.gd.dto;

import jakarta.validation.constraints.Size;

public record QuickJoinDto(
    @Size(max = 40) String category   // optional — filter by category
) {}
