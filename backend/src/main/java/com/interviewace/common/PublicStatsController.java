package com.interviewace.common;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

/**
 * Honest, public platform numbers for the landing page and matchmaking
 * screens — replaces the previously fabricated marketing metrics.
 * Cached for 60s to keep it cheap.
 */
@RestController
@RequestMapping("/api/public/stats")
public class PublicStatsController {

    private final UserRepository users;
    private final MockSessionRepository sessions;

    private volatile Map<String, Object> cache = Map.of();
    private volatile Instant cachedAt = Instant.EPOCH;

    public PublicStatsController(UserRepository users, MockSessionRepository sessions) {
        this.users = users;
        this.sessions = sessions;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> stats() {
        if (cachedAt.isBefore(Instant.now().minusSeconds(60))) {
            // Serialise the refresh: this public endpoint sits behind the
            // landing page, so on expiry many requests can arrive together —
            // exactly one should recompute (3 DB queries) while the rest wait
            // briefly and reuse its result.
            synchronized (this) {
                if (cachedAt.isBefore(Instant.now().minusSeconds(60))) {
                    cache = Map.of(
                        "developers", users.countByRole(Role.DEVELOPER),
                        "professionals", users.countByRole(Role.PROFESSIONAL),
                        "sessionsCompleted", sessions.countByStatus(com.interviewace.ai.domain.SessionStatus.COMPLETED)
                    );
                    cachedAt = Instant.now();
                }
            }
        }
        return ResponseEntity.ok(cache);
    }
}
