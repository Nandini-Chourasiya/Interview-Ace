package com.interviewace.common.config;

import com.interviewace.security.JwtService;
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
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.util.List;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtService jwt;
    private final List<String> allowedOrigins;

    public WebSocketConfig(JwtService jwt,
                           @Value("${interviewace.cors.allowed-origins:http://localhost:5173}") String[] allowedOrigins) {
        this.jwt = jwt;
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

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor
                    .getAccessor(message, StompHeaderAccessor.class);
                if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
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
                return message;
            }
        });
    }
}
