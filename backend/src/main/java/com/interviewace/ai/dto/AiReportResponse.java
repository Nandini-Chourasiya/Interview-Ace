package com.interviewace.ai.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record AiReportResponse(
    Long sessionId,
    int overall,
    int technical,
    int communication,
    int problemSolving,
    int confidence,
    int structure,
    String summary,
    List<String> strengths,
    List<String> weaknesses,
    List<String> roadmap,
    List<QuestionEvalDto> questions,
    Map<String, Object> metrics,
    Instant generatedAt
) {}
