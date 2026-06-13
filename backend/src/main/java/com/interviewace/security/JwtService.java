package com.interviewace.security;

import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Map;

@Service
public class JwtService {

    private final JwtProperties props;
    private final SecretKey signingKey;

    public JwtService(JwtProperties props) {
        this.props = props;
        byte[] bytes = props.getSecret().getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("interviewace.jwt.secret must be at least 32 bytes (256 bits)");
        }
        this.signingKey = Keys.hmacShaKeyFor(bytes);
    }

    public String issueAccessToken(User user) {
        Instant now = Instant.now();
        Instant exp = now.plus(Duration.ofMinutes(props.getAccessTtlMinutes()));
        return Jwts.builder()
            .issuer(props.getIssuer())
            .subject(String.valueOf(user.getId()))
            .claim("email", user.getEmail())
            .claim("role", user.getRole().name())
            .claim("name", user.getName())
            .issuedAt(Date.from(now))
            .expiration(Date.from(exp))
            .signWith(signingKey)
            .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser()
            .verifyWith(signingKey)
            .requireIssuer(props.getIssuer())
            .build()
            .parseSignedClaims(token)
            .getPayload();
    }

    public AuthenticatedPrincipal principalFromToken(String token) {
        Claims c = parse(token);
        return new AuthenticatedPrincipal(
            Long.parseLong(c.getSubject()),
            c.get("email", String.class),
            Role.valueOf(c.get("role", String.class)),
            c.get("name", String.class)
        );
    }

    public Duration getAccessTtl() { return Duration.ofMinutes(props.getAccessTtlMinutes()); }
    public Duration getRefreshTtl() { return Duration.ofDays(props.getRefreshTtlDays()); }

    /**
     * The authenticated user, carried as the Spring Security principal AND used as
     * the STOMP WebSocket principal. Implementing {@link java.security.Principal}
     * with getName()=userId is critical: Spring's user-destination routing
     * (convertAndSendToUser(String.valueOf(userId), ...)) matches on principal.getName().
     * Without this, /user/queue/** pushes (match-found, notifications, WebRTC signals)
     * are silently dropped. The record's name() accessor still returns the display name.
     */
    public record AuthenticatedPrincipal(Long id, String email, Role role, String name)
            implements java.security.Principal {
        @Override
        public String getName() {
            return String.valueOf(id);
        }
    }
}
