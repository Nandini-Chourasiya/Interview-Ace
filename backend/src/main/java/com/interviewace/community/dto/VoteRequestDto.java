package com.interviewace.community.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record VoteRequestDto(
    @NotNull @Min(-1) @Max(1) Integer value   // -1, 0 (clear), 1
) {}
