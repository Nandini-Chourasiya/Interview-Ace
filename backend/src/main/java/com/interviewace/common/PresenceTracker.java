package com.interviewace.common;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Lightweight real-time presence: a user counts as "online" if any
 * authenticated request carried their token within the window. Fed by
 * JwtAuthFilter on every request — no DB writes, entries expire on their own.
 */
@Component
public class PresenceTracker {

    private static final Duration ONLINE_WINDOW = Duration.ofMinutes(5);

    private final Cache<Long, Boolean> active = Caffeine.newBuilder()
        .expireAfterWrite(ONLINE_WINDOW)
        .maximumSize(500_000)
        .build();

    public void touch(Long userId) {
        if (userId != null) active.put(userId, Boolean.TRUE);
    }

    public long onlineCount() {
        active.cleanUp(); // evict expired entries before counting
        return active.estimatedSize();
    }
}
