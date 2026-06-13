package com.interviewace.ai.dto;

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
    Integer overallScore
) {
    public static SessionSummary of(MockSession s, Integer overallScore) {
        return new SessionSummary(
            s.getId(),
            s.getDomain(),
            s.getTargetLevel(),
            s.getStatus(),
            s.getCreatedAt(),
            s.getEndedAt(),
            overallScore
        );
    }
}
