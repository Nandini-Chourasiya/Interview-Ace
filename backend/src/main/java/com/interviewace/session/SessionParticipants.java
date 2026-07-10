package com.interviewace.session;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import org.springframework.stereotype.Component;

/**
 * Single source of truth for "is this user a participant of this 1:1 session?"
 * Used both by the STOMP @MessageMapping handlers (gating sends) and by the
 * channel interceptor in WebSocketConfig (gating topic SUBSCRIBEs) — before it
 * was extracted, only sends were checked and any authenticated user could
 * subscribe to another session's chat/code topics.
 */
@Component
public class SessionParticipants {

    private final MockSessionRepository sessions;

    public SessionParticipants(MockSessionRepository sessions) {
        this.sessions = sessions;
    }

    public boolean isParticipant(Long sessionId, Long userId) {
        if (sessionId == null || userId == null) return false;
        MockSession s = sessions.findById(sessionId).orElse(null);
        if (s == null) return false;
        if (s.getDeveloper() != null && s.getDeveloper().getId().equals(userId)) return true;
        if (s.getProfessional() != null && s.getProfessional().getId().equals(userId)) return true;
        if (s.getStrangerOpponent() != null && s.getStrangerOpponent().getId().equals(userId)) return true;
        return false;
    }
}
