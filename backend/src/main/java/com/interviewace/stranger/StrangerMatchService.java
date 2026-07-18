package com.interviewace.stranger;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.stranger.dto.JoinQueueRequest;
import com.interviewace.stranger.dto.MatchFoundEvent;
import com.interviewace.stranger.dto.QueueStatus;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * In-process FIFO matchmaking queue. One deque per domain. When a user
 * joins, we look for any other waiter with the same domain and pair them
 * — first-come-first-served. Swap to a Redis-backed implementation when
 * we run on more than one node.
 */
@Service
public class StrangerMatchService {

    /** domain (lowercased) -> queue of waiting userIds. */
    private final Map<String, ConcurrentLinkedDeque<QueueEntry>> queues = new ConcurrentHashMap<>();
    /** userId -> entry (so we can look up status without scanning every queue). */
    private final Map<Long, QueueEntry> byUser = new ConcurrentHashMap<>();
    /**
     * userId -> recent match result. POLL FALLBACK: the match-found WebSocket
     * push can be missed (socket reconnecting at that exact moment). The
     * frontend polls /api/stranger/status while searching; if a recent match
     * exists here, status() returns its sessionId/roomCode so the user is
     * never stranded on the "searching…" screen. TTL-cleaned lazily on read
     * and swept periodically (users who never poll again would otherwise
     * leak entries until process restart).
     */
    private final Map<Long, TimedMatch> recentMatches = new ConcurrentHashMap<>();
    private static final long MATCH_TTL_MS = 2 * 60 * 1000;

    private record TimedMatch(MatchFoundEvent event, Instant at) {}

    /** Periodic sweep of expired match entries (lazy eviction only fires when the user polls). */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void sweepExpiredMatches() {
        Instant cutoff = Instant.now().minusMillis(MATCH_TTL_MS);
        recentMatches.entrySet().removeIf(e -> e.getValue().at().isBefore(cutoff));
    }

    private final SecureRandom random = new SecureRandom();

    private final UserRepository users;
    private final MockSessionRepository sessions;
    private final NotificationService notifications;

    public StrangerMatchService(UserRepository users,
                                MockSessionRepository sessions,
                                NotificationService notifications) {
        this.users = users;
        this.sessions = sessions;
        this.notifications = notifications;
    }

    /**
     * Join the queue. Returns matched session immediately, or queued state.
     *
     * SYNCHRONIZED: the "poll a waiter, else enqueue" sequence must be atomic.
     * Without this, two users clicking "Find a partner" at the same instant can
     * both poll an empty queue before either enqueues — so neither matches and
     * both wait forever. Serializing joins (fast, in-memory) eliminates the race.
     */
    @Transactional
    public synchronized QueueStatus join(Long userId, JoinQueueRequest req) {
        User self = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (self.getRole() != Role.DEVELOPER) {
            throw ApiException.forbidden("Only developers can stranger-match");
        }
        if (byUser.containsKey(userId)) {
            // already queued or matched: return current status
            return status(userId);
        }
        // A fresh join supersedes any old match result.
        recentMatches.remove(userId);

        String key = req.domain().toLowerCase();
        ConcurrentLinkedDeque<QueueEntry> q = queues.computeIfAbsent(key, k -> new ConcurrentLinkedDeque<>());

        // Try to poll an existing waiter — same domain first, then the "any"
        // pool; an "any" joiner pairs with the first valid waiter anywhere.
        QueueEntry waiter = pollWaiter(key, userId);
        if (waiter != null) {
            byUser.remove(waiter.userId);
            // Prefer the concrete domain over "any" for the session record.
            String matchDomain = "any".equals(waiter.domain) ? key : waiter.domain;
            MockSession session = createPairedSession(waiter.userId, userId, matchDomain);
            pushMatchEvents(waiter.userId, userId, session);
            User opp = users.findById(waiter.userId).orElse(null);
            return new QueueStatus(false, matchDomain, 0, q.size(), session.getId(), session.getRoomCode(),
                waiter.userId, opp == null ? null : opp.getName(), opp == null ? null : opp.getAvatarUrl());
        }

        // No waiter — enqueue self
        QueueEntry entry = new QueueEntry(userId, key, Instant.now());
        q.offerLast(entry);
        byUser.put(userId, entry);
        return new QueueStatus(true, key, q.size(), q.size(), null, null);
    }

    /** First valid waiter for this domain key ("any" scans every queue). */
    private QueueEntry pollWaiter(String key, Long selfId) {
        if ("any".equals(key)) {
            for (ConcurrentLinkedDeque<QueueEntry> queue : queues.values()) {
                QueueEntry w = pollValid(queue, selfId);
                if (w != null) return w;
            }
            return null;
        }
        QueueEntry w = pollValid(queues.get(key), selfId);
        return w != null ? w : pollValid(queues.get("any"), selfId);
    }

    /** Poll entries off a queue until one still belongs to an active waiter. */
    private QueueEntry pollValid(ConcurrentLinkedDeque<QueueEntry> q, Long selfId) {
        if (q == null) return null;
        QueueEntry e;
        while ((e = q.pollFirst()) != null) {
            if (!e.userId.equals(selfId) && byUser.containsKey(e.userId)) return e;
        }
        return null;
    }

    @Transactional
    public QueueStatus leave(Long userId) {
        QueueEntry e = byUser.remove(userId);
        if (e == null) return new QueueStatus(false, null, 0, 0, null, null);
        ConcurrentLinkedDeque<QueueEntry> q = queues.get(e.domain);
        if (q != null) q.remove(e);
        return new QueueStatus(false, e.domain, 0, q == null ? 0 : q.size(), null, null);
    }

    public QueueStatus status(Long userId) {
        // Poll fallback: if this user was matched recently, report the session
        // even if the WebSocket push never reached them.
        TimedMatch tm = recentMatches.get(userId);
        if (tm != null) {
            if (tm.at().isBefore(Instant.now().minusMillis(MATCH_TTL_MS))) {
                recentMatches.remove(userId);
            } else {
                MatchFoundEvent m = tm.event();
                return new QueueStatus(false, m.domain(), 0, 0, m.sessionId(), m.roomCode(),
                    m.opponentUserId(), m.opponentName(), m.opponentAvatarUrl());
            }
        }
        QueueEntry e = byUser.get(userId);
        if (e == null) return new QueueStatus(false, null, 0, 0, null, null);
        ConcurrentLinkedDeque<QueueEntry> q = queues.get(e.domain);
        int pos = 1;
        if (q != null) {
            for (QueueEntry x : q) {
                if (x.userId.equals(userId)) break;
                pos++;
            }
        }
        return new QueueStatus(true, e.domain, pos, q == null ? 0 : q.size(), null, null);
    }

    /** How many developers are currently waiting in any queue. */
    public int waitingCount() {
        return byUser.size();
    }

    /* ─────────────── helpers ─────────────── */

    private MockSession createPairedSession(Long aId, Long bId, String domain) {
        User a = users.findById(aId).orElseThrow();
        User b = users.findById(bId).orElseThrow();
        MockSession s = new MockSession();
        s.setSessionType(SessionType.STRANGER);
        s.setDeveloper(a);                  // the "earlier" waiter as developer
        s.setStrangerOpponent(b);
        s.setDomain(domain);
        s.setMode("VIDEO");
        s.setCameraEnabled(true);
        s.setStatus(SessionStatus.IN_PROGRESS);
        s.setStartedAt(Instant.now());
        s.setScheduledAt(Instant.now());
        s.setRoomCode(generateRoomCode());
        s.setDurationMin(45);
        return sessions.save(s);
    }

    private void pushMatchEvents(Long userAId, Long userBId, MockSession session) {
        User a = users.findById(userAId).orElseThrow();
        User b = users.findById(userBId).orElseThrow();

        var eventForA = new MatchFoundEvent(session.getId(), session.getRoomCode(), session.getDomain(),
            b.getId(), b.getName(), b.getAvatarUrl());
        var eventForB = new MatchFoundEvent(session.getId(), session.getRoomCode(), session.getDomain(),
            a.getId(), a.getName(), a.getAvatarUrl());

        // Record for the poll fallback BEFORE pushing — so status() can answer
        // even if the socket push is missed.
        Instant now = Instant.now();
        recentMatches.put(userAId, new TimedMatch(eventForA, now));
        recentMatches.put(userBId, new TimedMatch(eventForB, now));

        notifications.pushEphemeral(userAId, "/queue/match-found", eventForA);
        notifications.pushEphemeral(userBId, "/queue/match-found", eventForB);

        notifications.notify(userAId, NotificationType.MATCH_FOUND, "Stranger match found",
            "You're paired with " + b.getName(), "/sessions/" + session.getId());
        notifications.notify(userBId, NotificationType.MATCH_FOUND, "Stranger match found",
            "You're paired with " + a.getName(), "/sessions/" + session.getId());
    }

    private String generateRoomCode() {
        byte[] bytes = new byte[8];
        random.nextBytes(bytes);
        return "rm-" + HexFormat.of().formatHex(bytes);
    }

    private record QueueEntry(Long userId, String domain, Instant joinedAt) {}
}
