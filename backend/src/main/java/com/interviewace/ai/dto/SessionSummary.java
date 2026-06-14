package com.interviewace.ai.dto;

import com.interviewace.ai.domain.AiReport;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;

import java.time.Instant;

public record SessionSummary(
    Long id,
    String domain,
    String targetLevel,
    SessionStatus status,
    Instant createdAt,
    Instant endedAt,
    Integer overallScore,
    Integer technicalScore,
    Integer communicationScore
) {
    /** Build a summary from a session and its report (report may be null if not generated yet). */
    public static SessionSummary of(MockSession s, AiReport report) {
        return new SessionSummary(
            s.getId(),
            s.getDomain(),
            s.getTargetLevel(),
            s.getStatus(),
            s.getCreatedAt(),
            s.getEndedAt(),
            report == null ? null : report.getOverallScore(),
            report == null ? null : report.getTechnicalScore(),
            report == null ? null : report.getCommunicationScore()
        );
    }
}
