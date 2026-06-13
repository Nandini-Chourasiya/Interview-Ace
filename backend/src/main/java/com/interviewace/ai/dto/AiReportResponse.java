package com.interviewace.ai.dto;

import java.time.Instant;
import java.util.List;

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
    Instant generatedAt
) {}
