package com.interviewace.common.ratelimit;

import com.interviewace.security.JwtService;
import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

import java.io.IOException;
import java.time.Duration;

/**
 * In-memory rate limiter using Bucket4j. Limits applied:
 *   /api/auth/login,signup,refresh      → 10 req/min per IP   (brute-force defence)
 *   /api/payments/webhook               → 60 req/min per IP   (Razorpay should be well under)
 *   anonymous GET to public endpoints   → 60 req/min per IP
 *   authenticated GET                   → 200 req/min per userId
 *   authenticated write (non-GET)       → 60 req/min per userId
 *
 * On exhaustion: 429 Too Many Requests + Retry-After header (seconds).
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

    private final JwtService jwt;

    /**
     * Buckets are evicted after 10 minutes without access. A bucket's whole
     * refill window is 1 minute, so eviction can never make a client's limit
     * stricter — it only stops the map growing one entry per distinct IP/user
     * ever seen over a long-running instance's lifetime.
     */
    private final Cache<String, Bucket> buckets = Caffeine.newBuilder()
        .expireAfterAccess(Duration.ofMinutes(10))
        .maximumSize(100_000)
        .build();

    public RateLimitFilter(JwtService jwt) {
        this.jwt = jwt;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        // Skip non-API paths (static files, swagger UI, h2-console, ws handshake)
        String path = req.getRequestURI();
        if (!path.startsWith("/api/")) {
            chain.doFilter(req, res);
            return;
        }

        Bucket bucket = bucketFor(req);
        ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
        if (!probe.isConsumed()) {
            long waitSec = Math.max(1, probe.getNanosToWaitForRefill() / 1_000_000_000L);
            res.setStatus(429); // Too Many Requests
            res.setHeader("Retry-After", String.valueOf(waitSec));
            res.setHeader("X-RateLimit-Remaining", "0");
            res.setContentType("application/json");
            res.getWriter().write("{\"error\":\"Too Many Requests\",\"retryAfterSeconds\":" + waitSec + "}");
            return;
        }
        res.setHeader("X-RateLimit-Remaining", String.valueOf(probe.getRemainingTokens()));
        chain.doFilter(req, res);
    }

    // Per-minute request limits (see class javadoc for rationale)
    private static final int AUTH_PER_MIN = 10;
    private static final int WEBHOOK_PER_MIN = 60;
    private static final int ANON_PER_MIN = 60;
    private static final int USER_WRITE_PER_MIN = 60;
    private static final int USER_READ_PER_MIN = 200;
    private static final int GD_JOIN_PER_MIN = 15;
    private static final java.util.regex.Pattern GD_JOIN =
        java.util.regex.Pattern.compile("^/api/gd/rooms/[^/]+/join$");

    private Bucket bucketFor(HttpServletRequest req) {
        String path = req.getRequestURI();
        String ip = clientIp(req);

        // Auth endpoints: strict per-IP limit
        if (path.startsWith("/api/auth/")) {
            return buckets.get("auth:" + ip, k -> newBucket(AUTH_PER_MIN, Duration.ofMinutes(1)));
        }
        // Razorpay webhook
        if (path.equals("/api/payments/webhook")) {
            return buckets.get("webhook:" + ip, k -> newBucket(WEBHOOK_PER_MIN, Duration.ofMinutes(1)));
        }

        Long userId = tryExtractUserId(req);
        if (userId == null) {
            return buckets.get("anon:" + ip, k -> newBucket(ANON_PER_MIN, Duration.ofMinutes(1)));
        }

        // GD room joins get a bucket stricter than the generic write limit:
        // the join path resolves attacker-supplied room codes, so this blunts
        // automated code-enumeration attempts (on top of codes being
        // 64-bit random and thus unguessable in practice).
        if (GD_JOIN.matcher(path).matches()) {
            return buckets.get("gdjoin:" + userId, k -> newBucket(GD_JOIN_PER_MIN, Duration.ofMinutes(1)));
        }

        // Authenticated user
        boolean isWrite = !"GET".equalsIgnoreCase(req.getMethod());
        String key = (isWrite ? "write:" : "read:") + userId;
        int capacity = isWrite ? USER_WRITE_PER_MIN : USER_READ_PER_MIN;
        return buckets.get(key, k -> newBucket(capacity, Duration.ofMinutes(1)));
    }

    private Long tryExtractUserId(HttpServletRequest req) {
        String header = req.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) return null;
        try {
            AuthenticatedPrincipal p = jwt.principalFromToken(header.substring(7));
            return p.id();
        } catch (Exception e) {
            return null;
        }
    }

    private static String clientIp(HttpServletRequest req) {
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) return fwd.split(",")[0].trim();
        return req.getRemoteAddr();
    }

    private static Bucket newBucket(int capacity, Duration window) {
        return Bucket.builder()
            .addLimit(Bandwidth.builder().capacity(capacity).refillGreedy(capacity, window).build())
            .build();
    }
}
