package com.interviewace.gd;

import com.interviewace.gd.domain.GdRoom;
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
 * STOMP endpoints for live GD rooms. Rooms are addressed by their public
 * room_code (never the numeric id — see GdController):
 *
 *   PUB  /app/gd/{code}/message      →  /topic/gd/{code}/messages
 *   PUB  /app/gd/{code}/signal       →  /user/{toUserId}/queue/gd/{code}/signal
 *
 *   SUB  /topic/gd/{code}/state      ← presence + room metadata broadcasts
 *   SUB  /topic/gd/{code}/messages   ← chat
 *   SUB  /user/queue/gd/{code}/signal  ← per-user WebRTC payload relay
 *
 * SUBSCRIBE-time authorization for the /topic destinations lives in
 * WebSocketConfig's channel interceptor (room participants only).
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

    @MessageMapping("/gd/{code}/message")
    public void chat(@DestinationVariable String code,
                     @Payload ChatPayload payload,
                     Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null) return;
        if (payload.body() == null || payload.body().isBlank()) return;

        try {
            // persist + broadcast; participant check happens inside
            GdRoom room = gd.requireByCode(code);
            gd.postMessage(me.id(), room, payload.body().trim());
        } catch (Exception e) {
            log.warn("Failed to broadcast chat to room {}: {}", code, e.getMessage());
        }
    }

    @MessageMapping("/gd/{code}/signal")
    public void signal(@DestinationVariable String code,
                       @Payload SignalingMessage msg,
                       Authentication auth) {
        AuthenticatedPrincipal me = principal(auth);
        if (me == null || msg.toUserId() == null) return;
        var fwd = new SignalingMessage(msg.type(), me.id(), msg.toUserId(), msg.payload());
        broker.convertAndSendToUser(
            String.valueOf(msg.toUserId()),
            "/queue/gd/" + code + "/signal",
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
