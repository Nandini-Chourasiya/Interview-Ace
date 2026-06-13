package com.interviewace.ai.dto;

/**
 * Response after starting a session or submitting an answer.
 * - If `finished`, no nextQuestion is supplied; client should call /end to get report.
 */
public record AiTurnResponse(
    Long sessionId,
    int questionNumber,
    int totalQuestions,
    String nextQuestion,
    boolean finished
) {}
