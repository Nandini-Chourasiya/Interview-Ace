package com.interviewace.common.config;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.gd.GdParticipantRepository;
import com.interviewace.gd.GdRoomRepository;
import com.interviewace.gd.domain.GdParticipant;
import com.interviewace.gd.domain.GdRoom;
import com.interviewace.gd.domain.RoomStatus;
import com.interviewace.security.JwtService;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.SimpleMessageConverter;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

/**
 * SUBSCRIBE-time authorization for broadcast topics (WebSocketConfig's channel
 * interceptor): before it existed, only SENDS were participant-checked, so any
 * authenticated user could subscribe to /topic/sessions/{id} (live chat +
 * shared code pad) or /topic/gd/{code}/messages for a room they never joined
 * and silently read everything.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:wsauthtest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class WebSocketSubscribeAuthorizationTest {

    @LocalServerPort int port;

    @Autowired UserRepository users;
    @Autowired MockSessionRepository sessions;
    @Autowired GdRoomRepository gdRooms;
    @Autowired GdParticipantRepository gdParticipants;
    @Autowired JwtService jwt;
    @Autowired SimpMessagingTemplate broker;

    private User devA, devB, outsider;
    private Long sessionId;
    private String gdRoomCode;

    @BeforeAll
    void setup() {
        devA = addUser("ws-dev-a@test.local", "Dev A");
        devB = addUser("ws-dev-b@test.local", "Dev B");
        outsider = addUser("ws-outsider@test.local", "Outsider");

        // Stranger-match session between devA and devB.
        MockSession s = new MockSession();
        s.setSessionType(SessionType.STRANGER);
        s.setDeveloper(devA);
        s.setStrangerOpponent(devB);
        s.setDomain("Backend");
        s.setMode("VIDEO");
        s.setCameraEnabled(true);
        s.setStatus(SessionStatus.IN_PROGRESS);
        s.setStartedAt(Instant.now());
        s.setScheduledAt(Instant.now());
        s.setRoomCode("rm-test-" + System.nanoTime());
        s.setDurationMin(45);
        sessionId = sessions.save(s).getId();

        // GD room devA joined; the outsider never did.
        GdRoom room = new GdRoom();
        room.setRoomCode("gd-test-" + System.nanoTime());
        room.setTopic("Test topic");
        room.setCategory("General");
        room.setStatus(RoomStatus.ACTIVE);
        room.setHostId(devA.getId());
        room = gdRooms.save(room);
        gdParticipants.save(new GdParticipant(room.getId(), devA.getId()));
        gdRoomCode = room.getRoomCode();
    }

    private User addUser(String email, String name) {
        User u = new User();
        u.setEmail(email);
        u.setName(name);
        u.setRole(Role.DEVELOPER);
        u.setPasswordHash("x");
        return users.save(u);
    }

    /* ─────────────── STOMP client plumbing ─────────────── */

    private record Client(StompSession session, CountDownLatch errors) {}

    private Client connect(User as) throws Exception {
        WebSocketStompClient stomp = new WebSocketStompClient(new StandardWebSocketClient());
        stomp.setMessageConverter(new SimpleMessageConverter());
        StompHeaders connectHeaders = new StompHeaders();
        connectHeaders.add("Authorization", "Bearer " + jwt.issueAccessToken(as));
        CountDownLatch errors = new CountDownLatch(1);
        StompSessionHandler handler = new StompSessionHandlerAdapter() {
            @Override
            public void handleException(StompSession s, StompCommand c, StompHeaders h, byte[] p, Throwable ex) {
                errors.countDown();
            }
            @Override
            public void handleTransportError(StompSession s, Throwable ex) {
                errors.countDown();
            }
        };
        StompSession session = stomp
            .connectAsync("ws://localhost:" + port + "/ws-native", new WebSocketHttpHeaders(), connectHeaders, handler)
            .get(10, TimeUnit.SECONDS);
        return new Client(session, errors);
    }

    /**
     * StompSession.subscribe is async — a broadcast fired immediately after can
     * beat the broker's registration of the subscription. Re-send until the
     * subscriber sees it (rejection tests don't need this: there we assert
     * absence after the ERROR frame already proved the SUBSCRIBE was handled).
     */
    private String broadcastUntilReceived(BlockingQueue<String> inbox, String destination, Object payload)
            throws InterruptedException {
        for (int i = 0; i < 10; i++) {
            broker.convertAndSend(destination, payload);
            String seen = inbox.poll(500, TimeUnit.MILLISECONDS);
            if (seen != null) return seen;
        }
        return null;
    }

    private BlockingQueue<String> subscribeCollecting(StompSession session, String destination) {
        BlockingQueue<String> received = new LinkedBlockingQueue<>();
        session.subscribe(destination, new StompFrameHandler() {
            @Override public Type getPayloadType(StompHeaders headers) { return byte[].class; }
            @Override public void handleFrame(StompHeaders headers, Object payload) {
                received.add(new String((byte[]) payload, StandardCharsets.UTF_8));
            }
        });
        return received;
    }

    /* ─────────────── tests ─────────────── */

    @Test
    void nonParticipant_subscribingToSessionTopic_isRejected_andReceivesNothing() throws Exception {
        Client participant = connect(devA);
        Client intruder = connect(outsider);
        try {
            BlockingQueue<String> participantInbox = subscribeCollecting(participant.session(), "/topic/sessions/" + sessionId);
            BlockingQueue<String> intruderInbox = subscribeCollecting(intruder.session(), "/topic/sessions/" + sessionId);

            // The interceptor throws on the intruder's SUBSCRIBE → ERROR frame.
            assertTrue(intruder.errors().await(5, TimeUnit.SECONDS),
                "expected the non-participant's SUBSCRIBE to be refused with an ERROR frame");

            // A message actually reaching the topic (as a participant send would)
            // must arrive at the participant and never at the intruder.
            String seen = broadcastUntilReceived(participantInbox, "/topic/sessions/" + sessionId,
                Map.of("fromUserId", devA.getId(), "fromName", "Dev A", "body", "secret"));
            assertNotNull(seen, "participant should receive the topic broadcast");
            assertTrue(seen.contains("secret"));
            assertNull(intruderInbox.poll(1500, TimeUnit.MILLISECONDS),
                "non-participant must not receive session chat broadcasts");
        } finally {
            safeDisconnect(participant, intruder);
        }
    }

    @Test
    void nonParticipant_subscribingToSessionCodeTopic_isRejected() throws Exception {
        Client intruder = connect(outsider);
        try {
            BlockingQueue<String> inbox = subscribeCollecting(intruder.session(), "/topic/sessions/" + sessionId + "/code");
            assertTrue(intruder.errors().await(5, TimeUnit.SECONDS),
                "expected the non-participant's code-pad SUBSCRIBE to be refused");
            broker.convertAndSend("/topic/sessions/" + sessionId + "/code",
                Map.of("fromUserId", devA.getId(), "code", "top secret solution"));
            assertNull(inbox.poll(1500, TimeUnit.MILLISECONDS),
                "non-participant must not receive shared code-pad contents");
        } finally {
            safeDisconnect(intruder);
        }
    }

    @Test
    void participant_subscribingToSessionTopic_isAccepted() throws Exception {
        Client participant = connect(devB); // strangerOpponent counts as participant
        try {
            BlockingQueue<String> inbox = subscribeCollecting(participant.session(), "/topic/sessions/" + sessionId);
            assertNotNull(broadcastUntilReceived(inbox, "/topic/sessions/" + sessionId, Map.of("body", "hello")),
                "participant subscription must work");
            assertEquals(1, participant.errors().getCount(), "participant must not get an ERROR frame");
        } finally {
            safeDisconnect(participant);
        }
    }

    @Test
    void nonMember_subscribingToGdRoomTopics_isRejected_memberIsNot() throws Exception {
        Client member = connect(devA);
        Client intruder = connect(outsider);
        try {
            BlockingQueue<String> memberInbox = subscribeCollecting(member.session(), "/topic/gd/" + gdRoomCode + "/messages");
            BlockingQueue<String> intruderInbox = subscribeCollecting(intruder.session(), "/topic/gd/" + gdRoomCode + "/messages");

            assertTrue(intruder.errors().await(5, TimeUnit.SECONDS),
                "expected the never-joined user's GD SUBSCRIBE to be refused");

            assertNotNull(broadcastUntilReceived(memberInbox, "/topic/gd/" + gdRoomCode + "/messages",
                    Map.of("fromUserId", devA.getId(), "body", "gd secret")),
                "room member should receive GD chat");
            assertNull(intruderInbox.poll(1500, TimeUnit.MILLISECONDS),
                "user who never joined the room must not receive its chat");
        } finally {
            safeDisconnect(member, intruder);
        }
    }

    /**
     * Regression guard for the send path (unchanged by this fix): a
     * non-participant publishing to the session's message/signal destinations
     * is dropped by LiveRoomSocketController's participant check.
     */
    @Test
    void nonParticipant_sendingChatOrSignal_isDropped() throws Exception {
        Client participant = connect(devA);
        Client intruder = connect(outsider);
        try {
            BlockingQueue<String> chatInbox = subscribeCollecting(participant.session(), "/topic/sessions/" + sessionId);
            BlockingQueue<String> signalInbox = subscribeCollecting(participant.session(), "/user/queue/sessions/" + sessionId + "/signal");

            // Prove both participant subscriptions are live first — otherwise a
            // relayed message could be missed and the test would pass falsely.
            assertNotNull(broadcastUntilReceived(chatInbox, "/topic/sessions/" + sessionId, Map.of("body", "warmup")));
            String signalDest = "/queue/sessions/" + sessionId + "/signal";
            String warmed = null;
            for (int i = 0; i < 10 && warmed == null; i++) {
                broker.convertAndSendToUser(String.valueOf(devA.getId()), signalDest, Map.of("type", "warmup"));
                warmed = signalInbox.poll(500, TimeUnit.MILLISECONDS);
            }
            assertNotNull(warmed, "participant signal queue must be live before the negative check");

            byte[] chat = "{\"body\":\"injected\"}".getBytes(StandardCharsets.UTF_8);
            intruder.session().send("/app/sessions/" + sessionId + "/message", chat);
            byte[] signal = ("{\"type\":\"offer\",\"toUserId\":" + devA.getId() + ",\"payload\":{}}")
                .getBytes(StandardCharsets.UTF_8);
            intruder.session().send("/app/sessions/" + sessionId + "/signal", signal);

            String leakedChat = chatInbox.poll(1500, TimeUnit.MILLISECONDS);
            assertNull(leakedChat, "a non-participant's chat send must not be broadcast");
            String leakedSignal = signalInbox.poll(1500, TimeUnit.MILLISECONDS);
            assertNull(leakedSignal, "a non-participant's signaling send must not be relayed");
        } finally {
            safeDisconnect(participant, intruder);
        }
    }

    private static void safeDisconnect(Client... clients) {
        for (Client c : clients) {
            try { if (c.session().isConnected()) c.session().disconnect(); } catch (Exception ignored) {}
        }
    }
}
