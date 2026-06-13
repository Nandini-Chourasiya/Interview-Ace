package com.interviewace.ai.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record StartAiSessionRequest(
    @NotBlank @Size(max = 40) String domain,
    @Size(max = 40) String targetLevel,
    @Size(max = 20) String difficulty,
    @Min(3) @Max(200) Integer questionCount
) {}
