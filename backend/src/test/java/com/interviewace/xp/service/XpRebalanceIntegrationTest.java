package com.interviewace.xp.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.attendance.SessionAttendanceRepository;
import com.interviewace.attendance.domain.SessionAttendance;
import com.interviewace.gd.GdParticipantRepository;
import com.interviewace.gd.GdRoomRepository;
import com.interviewace.gd.domain.GdParticipant;
import com.interviewace.gd.domain.GdRoom;
import com.interviewace.gd.domain.RoomStatus;
import com.interviewace.gd.service.GdTimerService;
import com.interviewace.session.service.SessionService;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Runtime verification of the XP rebalance, exercised through the REAL award
 * paths: GdTimerService.expireFinishedRooms (GD) and
 * SessionService.endStaleSessions → awardCompletionXp (peer/stranger).
 *
 * NOT @Transactional on purpose: XP is awarded in a REQUIRES_NEW transaction
 * (and the stranger award is deferred to after-commit), neither of which can
 * see data that a surrounding test transaction is still holding uncommitted.
 * Each test uses its own users so the shared in-memory schema stays isolated.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:xprebalance;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
class XpRebalanceIntegrationTest {

    @Autowired GdTimerService gdTimer;
    @Autowired SessionService sessionService;
    @Autowired UserRepository users;
    @Autowired DeveloperProfileRepository profiles;
    @Autowired GdRoomRepository rooms;
    @Autowired GdParticipantRepository participants;
    @Autowired MockSessionRepository sessions;
    @Autowired SessionAttendanceRepository attendance;

    // ── helpers ──────────────────────────────────────────────────────────────
    private User dev(String tag) {
        User u = new User();
        u.setEmail(tag + "-" + UUID.randomUUID() + "@test.local");
        u.setName(tag);
        u.setRole(Role.DEVELOPER);
        u.setPasswordHash("x");
        u = users.save(u);
        DeveloperProfile p = new DeveloperProfile();
        p.setUserId(u.getId()); // xp defaults to 0
        profiles.save(p);
        return u;
    }

    private int xpOf(Long userId) {
        return profiles.findById(userId).orElseThrow().getXp();
    }

    // ── GD: full 50, partial 25, never-joined 0 ──────────────────────────────
    @Test
    void gdRoom_awardsFullToStayers_partialToEarlyLeavers_nothingToAbsentees() {
        User stayer = dev("gd-stayer");
        User leaver = dev("gd-leaver");
        User absent = dev("gd-absent");

        Instant now = Instant.now();
        GdRoom room = new GdRoom();
        room.setRoomCode("rc-" + UUID.randomUUID());
        room.setTopic("System design tradeoffs");
        room.setCategory("Backend");
        room.setStatus(RoomStatus.ACTIVE);
        room.setHostId(stayer.getId());
        room.setStartedAt(now.minus(25, ChronoUnit.MINUTES));
        room.setEndsAt(now.minus(1, ChronoUnit.MINUTES)); // timer already expired
        room = rooms.save(room);

        GdParticipant a = participants.save(new GdParticipant(room.getId(), stayer.getId())); // still in room
        GdParticipant b = new GdParticipant(room.getId(), leaver.getId());
        b.setLeftAt(now.minus(10, ChronoUnit.MINUTES)); // left before the end
        participants.save(b);
        // 'absent' never joined → no gd_participant row.

        gdTimer.expireFinishedRooms();

        assertEquals(50, xpOf(stayer.getId()), "staying until the end earns full 50 XP");
        assertEquals(25, xpOf(leaver.getId()), "leaving early earns partial 25 XP");
        assertEquals(0, xpOf(absent.getId()), "never joining earns nothing");
        assertEquals(RoomStatus.ENDED, rooms.findById(room.getId()).orElseThrow().getStatus());
    }

    // ── GD: a second sweep must never pay again ──────────────────────────────
    @Test
    void gdRoom_isNotPaidTwiceOnASecondSweep() {
        User stayer = dev("gd2-stayer");
        Instant now = Instant.now();
        GdRoom room = new GdRoom();
        room.setRoomCode("rc-" + UUID.randomUUID());
        room.setTopic("Caching strategies");
        room.setCategory("Backend");
        room.setStatus(RoomStatus.ACTIVE);
        room.setHostId(stayer.getId());
        room.setEndsAt(now.minus(1, ChronoUnit.MINUTES));
        room = rooms.save(room);
        participants.save(new GdParticipant(room.getId(), stayer.getId()));

        gdTimer.expireFinishedRooms();
        gdTimer.expireFinishedRooms(); // room is ENDED now — must be skipped

        assertEquals(50, xpOf(stayer.getId()), "XP must be awarded exactly once");
    }

    // ── Stranger: both complete → 30 each; early-leaver → 0 ──────────────────
    @Test
    void strangerMatch_awardsOnlyParticipantsWhoStayedTheScheduledDuration() {
        User full = dev("peer-full");
        User early = dev("peer-early");

        int durationMin = 45;
        Instant now = Instant.now();
        // Started long enough ago that endStaleSessions() auto-completes it.
        Instant started = now.minus(durationMin + SessionService.JOIN_GRACE_MIN + 2, ChronoUnit.MINUTES);

        MockSession s = new MockSession();
        s.setSessionType(SessionType.STRANGER);
        s.setDeveloper(full);
        s.setStrangerOpponent(early);
        s.setDomain("Backend");
        s.setDurationMin(durationMin);
        s.setStatus(SessionStatus.IN_PROGRESS);
        s.setScheduledAt(started);
        s.setStartedAt(started);
        s = sessions.save(s);

        Instant end = started.plus(durationMin, ChronoUnit.MINUTES);
        attended(s.getId(), full.getId(), started, end);                                   // full attendance
        attended(s.getId(), early.getId(), started, started.plus(10, ChronoUnit.MINUTES)); // left at 10 min

        sessionService.endStaleSessions(); // auto-complete → deferred stranger award

        assertEquals(30, xpOf(full.getId()), "a peer who stayed the whole session earns 30 XP");
        assertEquals(0, xpOf(early.getId()), "a peer who left early earns nothing");
    }

    private void attended(Long sessionId, Long userId, Instant from, Instant to) {
        SessionAttendance a = new SessionAttendance(sessionId, userId, from);
        a.setLastSeenAt(to);
        a.setLeftAt(to);
        attendance.save(a);
    }
}
