package com.interviewace.ai.dto;

import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;

import java.time.Instant;
import java.util.List;

public record AiSessionDetail(
    Long id,
    String domain,
    String targetLevel,
    String difficulty,
    SessionStatus status,
    Instant startedAt,
    Instant endedAt,
    int questionCount,
    boolean hasReport,
    List<TranscriptMessageDto> transcript
) {
    public static AiSessionDetail of(MockSession s, int questionCount, boolean hasReport, List<TranscriptMessageDto> transcript) {
        return new AiSessionDetail(
            s.getId(),
            s.getDomain(),
            s.getTargetLevel(),
            s.getDifficulty(),
            s.getStatus(),
            s.getStartedAt(),
            s.getEndedAt(),
            questionCount,
            hasReport,
            transcript
        );
    }
}
