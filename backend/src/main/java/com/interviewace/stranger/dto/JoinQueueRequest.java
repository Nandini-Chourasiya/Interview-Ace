package com.interviewace.stranger.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record JoinQueueRequest(
    @NotBlank @Size(max = 40) String domain,
    @Size(max = 40) String preferredLanguage
) {}
