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

import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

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
    private final ConcurrentMap<String, Bucket> buckets = new ConcurrentHashMap<>();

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

    private Bucket bucketFor(HttpServletRequest req) {
        String path = req.getRequestURI();
        String ip = clientIp(req);

        // Auth endpoints: strict per-IP limit
        if (path.startsWith("/api/auth/")) {
            return buckets.computeIfAbsent("auth:" + ip, k -> newBucket(10, Duration.ofMinutes(1)));
        }
        // Razorpay webhook
        if (path.equals("/api/payments/webhook")) {
            return buckets.computeIfAbsent("webhook:" + ip, k -> newBucket(60, Duration.ofMinutes(1)));
        }

        Long userId = tryExtractUserId(req);
        if (userId == null) {
            return buckets.computeIfAbsent("anon:" + ip, k -> newBucket(60, Duration.ofMinutes(1)));
        }

        // Authenticated user
        boolean isWrite = !"GET".equalsIgnoreCase(req.getMethod());
        String key = (isWrite ? "write:" : "read:") + userId;
        int capacity = isWrite ? 60 : 200;
        return buckets.computeIfAbsent(key, k -> newBucket(capacity, Duration.ofMinutes(1)));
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
