package com.interviewace.presence;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Real-time presence, derived from live authenticated WebSocket connections.
 *
 * A user is "online" only while they hold at least one authenticated STOMP
 * connection (the app keeps one open on every signed-in page). Connections are
 * reference-counted so multiple tabs don't flip a user offline until the last
 * one closes. State is in-memory and ephemeral by design — it reflects who is
 * actually connected right now, never a stored/faked flag.
 */
@Service
public class PresenceService {

    private final ConcurrentHashMap<Long, Integer> connections = new ConcurrentHashMap<>();
    private final SimpMessagingTemplate broker;

    public PresenceService(SimpMessagingTemplate broker) {
        this.broker = broker;
    }

    /** A new authenticated connection opened. Broadcasts on the 0→1 transition. */
    public void connected(Long userId) {
        if (userId == null) return;
        int n = connections.merge(userId, 1, Integer::sum);
        if (n == 1) broadcast(userId, true);
    }

    /** A connection closed. Broadcasts offline only when the last one goes. */
    public void disconnected(Long userId) {
        if (userId == null) return;
        boolean[] wentOffline = {false};
        connections.computeIfPresent(userId, (k, v) -> {
            if (v <= 1) { wentOffline[0] = true; return null; }
            return v - 1;
        });
        if (wentOffline[0]) broadcast(userId, false);
    }

    public boolean isOnline(Long userId) {
        return userId != null && connections.containsKey(userId);
    }

    public Set<Long> onlineUserIds() {
        return connections.keySet();
    }

    private void broadcast(Long userId, boolean online) {
        try {
            broker.convertAndSend("/topic/presence", Map.of("userId", userId, "online", online));
        } catch (Exception ignored) {
            // A failed presence broadcast must never break connection handling.
        }
    }
}
