package com.interviewace.presence;

import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Bridges STOMP connection lifecycle to {@link PresenceService}. The user
 * principal is attached during the authenticated CONNECT (see WebSocketConfig),
 * so only real, authenticated connections count toward presence.
 *
 * The STOMP session id → user id mapping is captured at connect time because the
 * disconnect event's principal is not always populated; resolving the user from
 * the recorded session id guarantees a user is marked offline on disconnect.
 */
@Component
public class PresenceEventListener {

    private final PresenceService presence;
    private final ConcurrentHashMap<String, Long> sessionUser = new ConcurrentHashMap<>();

    public PresenceEventListener(PresenceService presence) {
        this.presence = presence;
    }

    @EventListener
    public void onConnected(SessionConnectedEvent event) {
        String sessionId = StompHeaderAccessor.wrap(event.getMessage()).getSessionId();
        Long userId = userId(event.getUser());
        if (sessionId != null && userId != null) {
            sessionUser.put(sessionId, userId);
            presence.connected(userId);
        }
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        Long userId = event.getSessionId() != null ? sessionUser.remove(event.getSessionId()) : null;
        if (userId == null) userId = userId(event.getUser()); // fallback if principal survived
        if (userId != null) presence.disconnected(userId);
    }

    private Long userId(Principal p) {
        if (p instanceof Authentication a && a.getPrincipal() instanceof AuthenticatedPrincipal ap) {
            return ap.id();
        }
        return null;
    }
}
