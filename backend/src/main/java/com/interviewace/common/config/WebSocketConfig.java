package com.interviewace.common.config;

import com.interviewace.gd.GdParticipantRepository;
import com.interviewace.gd.GdRoomRepository;
import com.interviewace.security.JwtService;
import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import com.interviewace.session.SessionParticipants;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.security.Principal;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtService jwt;
    private final SessionParticipants sessionParticipants;
    private final GdRoomRepository gdRooms;
    private final GdParticipantRepository gdParticipants;
    private final List<String> allowedOrigins;

    public WebSocketConfig(JwtService jwt,
                           SessionParticipants sessionParticipants,
                           GdRoomRepository gdRooms,
                           GdParticipantRepository gdParticipants,
                           @Value("${interviewace.cors.allowed-origins:http://localhost:5173}") String[] allowedOrigins) {
        this.jwt = jwt;
        this.sessionParticipants = sessionParticipants;
        this.gdRooms = gdRooms;
        this.gdParticipants = gdParticipants;
        // Must mirror CorsConfig: dev wildcard patterns + configured origins.
        // Browsers send an Origin header on the WS handshake (Node clients
        // don't), so any mismatch here 403s real browsers while tests pass.
        var patterns = new java.util.ArrayList<String>();
        patterns.add("http://localhost:*");
        patterns.add("http://127.0.0.1:*");
        patterns.add("http://192.168.*:*");
        // NOTE: no https://*.vercel.app wildcard — same reasoning as CorsConfig:
        // anyone can register a free vercel.app subdomain, so production origins
        // come only from interviewace.cors.allowed-origins (FRONTEND_URL).
        for (String s : allowedOrigins) {
            if (s != null && !s.isBlank()) patterns.add(s.trim());
        }
        this.allowedOrigins = List.copyOf(patterns);
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
            .setAllowedOriginPatterns(allowedOrigins.toArray(new String[0]))
            .withSockJS();
        // Native WebSocket endpoint (no SockJS) for clients that prefer raw WS
        registry.addEndpoint("/ws-native")
            .setAllowedOriginPatterns(allowedOrigins.toArray(new String[0]));
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Outbound: broadcast topics + per-user queues
        registry.enableSimpleBroker("/topic", "/queue");
        // Inbound: client publishes to /app/...
        registry.setApplicationDestinationPrefixes("/app");
        // Per-user destination prefix
        registry.setUserDestinationPrefix("/user");
    }

    // /topic/sessions/{id} and /topic/sessions/{id}/anything (e.g. /code)
    private static final Pattern SESSION_TOPIC = Pattern.compile("^/topic/sessions/(\\d+)(?:/.*)?$");
    // /topic/gd/{code}/anything (state, messages)
    private static final Pattern GD_TOPIC = Pattern.compile("^/topic/gd/([^/]+)(?:/.*)?$");

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor
                    .getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null) return message;

                if (StompCommand.CONNECT.equals(accessor.getCommand())) {
                    String authHeader = accessor.getFirstNativeHeader("Authorization");
                    if (authHeader != null && authHeader.startsWith("Bearer ")) {
                        String token = authHeader.substring(7);
                        try {
                            var principal = jwt.principalFromToken(token);
                            var auth = new UsernamePasswordAuthenticationToken(
                                principal,
                                null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + principal.role().name()))
                            );
                            accessor.setUser(auth);
                        } catch (Exception ignored) {
                            // bad token → connection refused below
                        }
                    }
                    if (accessor.getUser() == null) {
                        throw new IllegalArgumentException("WebSocket auth required");
                    }
                }

                // Broadcast-topic subscriptions carry live room content, so they
                // are authorized HERE, not just at send time — before this check
                // any authenticated user could subscribe to another session's
                // chat/code topics (or a GD room they never joined) and silently
                // read everything. /user/queue/** needs no check: Spring routes
                // those per-connection to the addressed principal only.
                if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    authorizeSubscription(accessor.getDestination(), accessor.getUser());
                }
                return message;
            }
        });
    }

    private void authorizeSubscription(String destination, Principal user) {
        if (destination == null || !destination.startsWith("/topic/")) return;

        Matcher session = SESSION_TOPIC.matcher(destination);
        if (session.matches()) {
            Long sessionId = Long.valueOf(session.group(1));
            Long userId = userIdOf(user);
            if (userId == null || !sessionParticipants.isParticipant(sessionId, userId)) {
                throw new IllegalArgumentException("Not a participant of session " + sessionId);
            }
            return;
        }

        Matcher gd = GD_TOPIC.matcher(destination);
        if (gd.matches()) {
            String code = gd.group(1);
            Long userId = userIdOf(user);
            // GD rooms are multi-user and public-join, but only users who
            // actually joined (an active gd_participant row) may listen in.
            Long roomId = gdRooms.findByRoomCode(code)
                .map(com.interviewace.gd.domain.GdRoom::getId)
                .orElse(null);
            if (userId == null || roomId == null
                    || gdParticipants.findByRoomIdAndUserIdAndLeftAtIsNull(roomId, userId).isEmpty()) {
                throw new IllegalArgumentException("Not a participant of GD room " + code);
            }
        }
    }

    private static Long userIdOf(Principal user) {
        if (user instanceof Authentication auth
                && auth.getPrincipal() instanceof AuthenticatedPrincipal p) {
            return p.id();
        }
        return null;
    }
}
