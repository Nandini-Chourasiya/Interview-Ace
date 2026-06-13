package com.interviewace.session;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import com.interviewace.session.dto.ChatMessage;
import com.interviewace.session.dto.SignalingMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.time.Instant;

/**
 * STOMP endpoints for the live session room:
 *
 *   /app/sessions/{id}/message  →  /topic/sessions/{id}        (chat)
 *   /app/sessions/{id}/signal   →  /user/{toUserId}/queue/sessions/{id}/signal   (WebRTC)
 *
 * Authorization: the authenticated user must be a participant of the session.
 */
@Controller
public class LiveRoomSocketController {

    private static final Logger log = LoggerFactory.getLogger(LiveRoomSocketController.class);

    private final SimpMessagingTemplate broker;
    private final MockSessionRepository sessions;
    private final com.interviewace.session.service.SessionChatLog chatLog;

    public LiveRoomSocketController(SimpMessagingTemplate broker, MockSessionRepository sessions,
                                    com.interviewace.session.service.SessionChatLog chatLog) {
        this.broker = broker;
        this.sessions = sessions;
        this.chatLog = chatLog;
    }

    @MessageMapping("/sessions/{sessionId}/message")
    public void chat(@DestinationVariable Long sessionId,
                     @Payload ChatMessage incoming,
                     Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null || !isParticipant(sessionId, me.id())) return;
        // Record in history so receivers' poll fallback delivers it even if
        // their socket misses the broadcast.
        chatLog.append(sessionId, me.id(), me.name(), incoming.body());
        ChatMessage out = new ChatMessage(me.id(), me.name(), incoming.body(), Instant.now());
        broker.convertAndSend("/topic/sessions/" + sessionId, out);
    }

    /** Shared code-pad sync — broadcast the latest code to the other participant. */
    @MessageMapping("/sessions/{sessionId}/code")
    public void code(@DestinationVariable Long sessionId,
                     @Payload java.util.Map<String, Object> payload,
                     Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null || !isParticipant(sessionId, me.id())) return;
        var out = new java.util.HashMap<String, Object>();
        out.put("fromUserId", me.id());
        out.put("code", payload.getOrDefault("code", ""));
        out.put("language", payload.getOrDefault("language", "javascript"));
        broker.convertAndSend("/topic/sessions/" + sessionId + "/code", out);
    }

    @MessageMapping("/sessions/{sessionId}/signal")
    public void signal(@DestinationVariable Long sessionId,
                       @Payload SignalingMessage msg,
                       Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null || !isParticipant(sessionId, me.id())) return;
        if (msg.toUserId() == null) {
            log.warn("Signaling msg missing toUserId from {}", me.id());
            return;
        }
        // Stamp sender, forward to recipient's per-user destination
        SignalingMessage forward = new SignalingMessage(msg.type(), me.id(), msg.toUserId(), msg.payload());
        broker.convertAndSendToUser(
            String.valueOf(msg.toUserId()),
            "/queue/sessions/" + sessionId + "/signal",
            forward
        );
    }

    /* ─────────────── helpers ─────────────── */

    private AuthenticatedPrincipal principal(Authentication auth) {
        if (auth == null) return null;
        Object p = auth.getPrincipal();
        return (p instanceof AuthenticatedPrincipal ap) ? ap : null;
    }

    private boolean isParticipant(Long sessionId, Long userId) {
        MockSession s = sessions.findById(sessionId).orElse(null);
        if (s == null) return false;
        if (s.getDeveloper() != null && s.getDeveloper().getId().equals(userId)) return true;
        if (s.getProfessional() != null && s.getProfessional().getId().equals(userId)) return true;
        if (s.getStrangerOpponent() != null && s.getStrangerOpponent().getId().equals(userId)) return true;
        return false;
    }
}
