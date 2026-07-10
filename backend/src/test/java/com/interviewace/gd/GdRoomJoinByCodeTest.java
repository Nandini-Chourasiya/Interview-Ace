package com.interviewace.gd;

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
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.*;

/**
 * GD rooms are addressed by an opaque room_code, not the sequential numeric id
 * that used to make every room enumerable (/api/gd/rooms/1/join, /2/join, ...).
 *
 *   - joining by a valid code works even for a user who never saw the lobby
 *     (rooms are intentionally public — a shared link must keep working);
 *   - unknown codes 404;
 *   - ENDED rooms 404 through the SAME status code, so their existence
 *     doesn't leak;
 *   - raw numeric ids no longer resolve to anything (the old endpoint shape
 *     is gone — a numeric value is just a code that matches no room).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:gdjointest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class GdRoomJoinByCodeTest {

    @Autowired TestRestTemplate rest;
    @Autowired UserRepository users;
    @Autowired GdRoomRepository rooms;
    @Autowired JwtService jwt;

    private String joinerToken;
    private GdRoom openRoom;
    private GdRoom endedRoom;

    @BeforeAll
    void setup() {
        User host = addUser("gd-host@test.local", "Host");
        User joiner = addUser("gd-joiner@test.local", "Joiner");
        joinerToken = jwt.issueAccessToken(joiner);

        openRoom = addRoom(host.getId(), RoomStatus.WAITING);
        endedRoom = addRoom(host.getId(), RoomStatus.ENDED);
    }

    private User addUser(String email, String name) {
        User u = new User();
        u.setEmail(email);
        u.setName(name);
        u.setRole(Role.DEVELOPER);
        u.setPasswordHash("x");
        return users.save(u);
    }

    private GdRoom addRoom(Long hostId, RoomStatus status) {
        GdRoom r = new GdRoom();
        r.setRoomCode("gd-" + java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        r.setTopic("Topic");
        r.setCategory("General");
        r.setStatus(status);
        r.setHostId(hostId);
        return rooms.save(r);
    }

    private ResponseEntity<String> join(String code) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(joinerToken);
        return rest.exchange("/api/gd/rooms/" + code + "/join", HttpMethod.POST,
            new HttpEntity<>(null, headers), String.class);
    }

    @Test
    void joinByCode_succeeds_forPublicRoom_evenWithoutLobbyOrInvite() {
        ResponseEntity<String> res = join(openRoom.getRoomCode());
        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertNotNull(res.getBody());
        assertTrue(res.getBody().contains(openRoom.getRoomCode()),
            "join response should reference the room by its code");
        assertFalse(res.getBody().contains("\"roomId\""),
            "numeric room id must not appear in the response");
    }

    @Test
    void joinUnknownCode_returns404() {
        assertEquals(HttpStatus.NOT_FOUND, join("gd-doesnotexist0000").getStatusCode());
    }

    @Test
    void joinEndedRoom_returns404_sameAsUnknown() {
        ResponseEntity<String> res = join(endedRoom.getRoomCode());
        assertEquals(HttpStatus.NOT_FOUND, res.getStatusCode(),
            "ended rooms must answer exactly like non-existent ones");
    }

    @Test
    void joinByNumericId_noLongerResolves() {
        // The old enumerable endpoint took the sequential PK. A numeric value
        // is now just a code that matches no room_code → 404.
        assertEquals(HttpStatus.NOT_FOUND, join(String.valueOf(openRoom.getId())).getStatusCode());
    }
}
