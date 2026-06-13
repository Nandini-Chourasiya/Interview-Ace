package com.interviewace.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AnswerRequest(
    @NotBlank @Size(max = 8000) String answer
) {}
