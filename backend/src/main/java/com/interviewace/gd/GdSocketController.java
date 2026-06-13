package com.interviewace.gd;

import com.interviewace.gd.domain.GdMessage;
import com.interviewace.gd.dto.GdMessageDto;
import com.interviewace.gd.service.GdRoomService;
import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import com.interviewace.session.dto.SignalingMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

/**
 * STOMP endpoints for live GD rooms:
 *
 *   PUB  /app/gd/{roomId}/message      →  /topic/gd/{roomId}/messages
 *   PUB  /app/gd/{roomId}/signal       →  /user/{toUserId}/queue/gd/{roomId}/signal
 *
 *   SUB  /topic/gd/{roomId}/state      ← presence + room metadata broadcasts
 *   SUB  /topic/gd/{roomId}/messages   ← chat
 *   SUB  /user/queue/gd/{roomId}/signal  ← per-user WebRTC payload relay
 */
@Controller
public class GdSocketController {

    private static final Logger log = LoggerFactory.getLogger(GdSocketController.class);

    private final SimpMessagingTemplate broker;
    private final GdRoomService gd;

    public GdSocketController(SimpMessagingTemplate broker, GdRoomService gd) {
        this.broker = broker;
        this.gd = gd;
    }

    @MessageMapping("/gd/{roomId}/message")
    public void chat(@DestinationVariable Long roomId,
                     @Payload ChatPayload payload,
                     Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null) return;
        if (payload.body() == null || payload.body().isBlank()) return;

        try {
            GdMessage saved = gd.persistMessage(roomId, me.id(), payload.body().trim());
            var out = new GdMessageDto(
                saved.getId(), roomId, me.id(), me.name(),
                saved.getBody(), saved.getCreatedAt()
            );
            broker.convertAndSend("/topic/gd/" + roomId + "/messages", out);
        } catch (Exception e) {
            log.warn("Failed to broadcast chat to room {}: {}", roomId, e.getMessage());
        }
    }

    @MessageMapping("/gd/{roomId}/signal")
    public void signal(@DestinationVariable Long roomId,
                       @Payload SignalingMessage msg,
                       Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null || msg.toUserId() == null) return;
        var fwd = new SignalingMessage(msg.type(), me.id(), msg.toUserId(), msg.payload());
        broker.convertAndSendToUser(
            String.valueOf(msg.toUserId()),
            "/queue/gd/" + roomId + "/signal",
            fwd
        );
    }

    private AuthenticatedPrincipal principal(Authentication auth) {
        if (auth == null) return null;
        Object p = auth.getPrincipal();
        return (p instanceof AuthenticatedPrincipal ap) ? ap : null;
    }

    /** Inbound chat payload — body only, sender stamped server-side. */
    public record ChatPayload(String body) {}
}
