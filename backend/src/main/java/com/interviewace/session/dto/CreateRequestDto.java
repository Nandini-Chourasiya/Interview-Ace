package com.interviewace.session.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public record CreateRequestDto(
    @NotNull Long professionalId,
    @NotBlank @Size(max = 40) String domain,
    @Min(15) @Max(120) Integer durationMin,
    @Size(max = 1000) String message,
    @Size(max = 3) List<Instant> proposedSlots
) {}
