package com.interviewace.ai.dto;

import com.interviewace.ai.domain.MessageSender;
import com.interviewace.ai.domain.SessionMessage;

import java.time.Instant;

public record TranscriptMessageDto(
    Long id,
    MessageSender sender,
    String body,
    Instant createdAt
) {
    public static TranscriptMessageDto from(SessionMessage m) {
        return new TranscriptMessageDto(m.getId(), m.getSender(), m.getBody(), m.getCreatedAt());
    }
}
