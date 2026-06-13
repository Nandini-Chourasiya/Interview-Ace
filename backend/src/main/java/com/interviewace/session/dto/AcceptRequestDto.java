package com.interviewace.session.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record AcceptRequestDto(
    @NotNull Instant chosenSlot,
    @Size(max = 20) String mode  // TEXT | VIDEO  (defaults to TEXT)
) {}
