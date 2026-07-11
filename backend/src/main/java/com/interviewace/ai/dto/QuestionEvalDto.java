package com.interviewace.ai.dto;

/** Per-question evaluation inside an AI interview report. */
public record QuestionEvalDto(
    int n,
    String question,
    String answer,
    Integer score,
    String evaluation,
    String ideal
) {}
