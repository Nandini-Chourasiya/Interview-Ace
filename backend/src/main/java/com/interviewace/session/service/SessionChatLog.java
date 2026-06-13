package com.interviewace.session.service;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.atomic.AtomicLong;

/**
 * In-memory chat history for live session rooms (stranger match / pro 1-on-1).
 *
 * Purpose: chat delivery must not depend on either side's WebSocket being
 * healthy at the moment a message is sent. Messages are appended here by BOTH
 * the REST endpoint and the STOMP handler; clients poll the list as a fallback
 * for any broadcast they missed. Last {@value #MAX_PER_SESSION} per session,
 * process-local (swap for Redis when running multiple nodes).
 */
@Service
public class SessionChatLog {

    public record Entry(long seq, Long fromUserId, String fromName, String body, Instant sentAt) {}

    private static final int MAX_PER_SESSION = 100;

    private final Map<Long, Deque<Entry>> bySession = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(1);

    public Entry append(Long sessionId, Long fromUserId, String fromName, String body) {
        Entry e = new Entry(seq.getAndIncrement(), fromUserId, fromName, body, Instant.now());
        Deque<Entry> q = bySession.computeIfAbsent(sessionId, k -> new ConcurrentLinkedDeque<>());
        q.addLast(e);
        while (q.size() > MAX_PER_SESSION) q.pollFirst();
        return e;
    }

    public List<Entry> list(Long sessionId) {
        Deque<Entry> q = bySession.get(sessionId);
        return q == null ? List.of() : List.copyOf(q);
    }
}
