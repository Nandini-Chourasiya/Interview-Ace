package com.interviewace.admin;

import com.interviewace.security.JwtService;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A professional who registers starts UNAPPROVED (verified = false):
 * invisible in developer search, 404 on direct detail lookup, unbookable, and
 * unable to accept requests — until an admin approves them via /api/admin.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:adminflowtest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AdminApprovalFlowTest {

    @Autowired TestRestTemplate rest;
    @Autowired UserRepository users;
    @Autowired ProfessionalProfileRepository proProfiles;
    @Autowired JwtService jwt;

    private String adminToken, devToken, proToken;
    private Long proId;

    @BeforeAll
    void setup() {
        User admin = addUser("flow-admin@test.local", "Admin", Role.ADMIN);
        User dev = addUser("flow-dev@test.local", "Dev", Role.DEVELOPER);
        User pro = addUser("flow-pro@test.local", "Pending Pro", Role.PROFESSIONAL);
        proId = pro.getId();

        // Complete profile (headline + rate) but NOT verified — exactly the
        // state a freshly-onboarded professional is in.
        ProfessionalProfile p = new ProfessionalProfile();
        p.setUserId(pro.getId());
        p.setHeadline("Staff SWE");
        p.setHourlyRatePaise(100000);
        p.setVerified(false);
        p.setOnboardingCompleted(true); // wizard finished — visible to admins
        proProfiles.save(p);

        adminToken = jwt.issueAccessToken(admin);
        devToken = jwt.issueAccessToken(dev);
        proToken = jwt.issueAccessToken(pro);
    }

    private User addUser(String email, String name, Role role) {
        User u = new User();
        u.setEmail(email);
        u.setName(name);
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    private HttpHeaders bearer(String token) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(token);
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    @Test
    @Order(1)
    void beforeApproval_professionalIsInvisibleAndUnbookable() {
        // Hidden from search
        ResponseEntity<String> list = rest.exchange("/api/professionals?size=50", HttpMethod.GET,
            new HttpEntity<>(bearer(devToken)), String.class);
        assertEquals(HttpStatus.OK, list.getStatusCode());
        assertFalse(list.getBody().contains("Pending Pro"), "unapproved pro must not appear in search");

        // Direct detail lookup 404s (no existence leak)
        assertEquals(HttpStatus.NOT_FOUND, rest.exchange("/api/professionals/" + proId, HttpMethod.GET,
            new HttpEntity<>(bearer(devToken)), String.class).getStatusCode());

        // Booking request toward them is refused
        ResponseEntity<String> book = rest.exchange("/api/sessions/requests", HttpMethod.POST,
            new HttpEntity<>("{\"professionalId\":" + proId + ",\"domain\":\"Backend\",\"durationMin\":45}", bearer(devToken)),
            String.class);
        assertEquals(HttpStatus.NOT_FOUND, book.getStatusCode(), "booking an unapproved pro must fail");
    }

    @Test
    @Order(2)
    void nonAdmins_cannotTouchTheApprovalApi() {
        assertEquals(HttpStatus.FORBIDDEN, rest.exchange("/api/admin/professionals", HttpMethod.GET,
            new HttpEntity<>(bearer(devToken)), String.class).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, rest.exchange("/api/admin/professionals/" + proId + "/approve",
            HttpMethod.PUT, new HttpEntity<>(bearer(proToken)), String.class).getStatusCode());
    }

    @Test
    @Order(3)
    void adminSeesPendingQueue_andApproves() {
        ResponseEntity<String> queue = rest.exchange("/api/admin/professionals?status=pending", HttpMethod.GET,
            new HttpEntity<>(bearer(adminToken)), String.class);
        assertEquals(HttpStatus.OK, queue.getStatusCode());
        assertTrue(queue.getBody().contains("Pending Pro"), "pending pro must be in the admin queue");

        ResponseEntity<String> approve = rest.exchange("/api/admin/professionals/" + proId + "/approve",
            HttpMethod.PUT, new HttpEntity<>(bearer(adminToken)), String.class);
        assertEquals(HttpStatus.OK, approve.getStatusCode());
        assertTrue(approve.getBody().contains("\"verified\":true"));
    }

    @Test
    @Order(4)
    void afterApproval_professionalIsVisibleAndBookable() {
        ResponseEntity<String> list = rest.exchange("/api/professionals?size=50", HttpMethod.GET,
            new HttpEntity<>(bearer(devToken)), String.class);
        assertTrue(list.getBody().contains("Pending Pro"), "approved pro must appear in search");

        assertEquals(HttpStatus.OK, rest.exchange("/api/professionals/" + proId, HttpMethod.GET,
            new HttpEntity<>(bearer(devToken)), String.class).getStatusCode());

        // Requests must now carry 1–3 proposed slots inside the 30-day window.
        String slot = java.time.Instant.now().plus(java.time.Duration.ofDays(2)).toString();
        ResponseEntity<String> book = rest.exchange("/api/sessions/requests", HttpMethod.POST,
            new HttpEntity<>("{\"professionalId\":" + proId + ",\"domain\":\"Backend\",\"durationMin\":45,"
                + "\"proposedSlots\":[\"" + slot + "\"]}", bearer(devToken)),
            String.class);
        assertEquals(HttpStatus.OK, book.getStatusCode(), "booking an approved pro must work");

        // A developer may hold only one active request per professional, so
        // cancel this one — otherwise the later slot-validation test (which
        // re-books the same pro) would be blocked with 409.
        String bookedId = book.getBody().replaceAll(".*\"id\"\\s*:\\s*(\\d+).*", "$1");
        rest.exchange("/api/sessions/requests/" + bookedId, HttpMethod.DELETE,
            new HttpEntity<>(bearer(devToken)), String.class);
    }

    /**
     * The 30-day booking window is enforced server-side: garbage years
     * (the "12-03-45766" corruption), past times, missing slots and
     * accept-time slot swaps must all be rejected with 400s.
     */
    @Test
    @Order(5)
    void bookingSlots_areValidatedServerSide() {
        // No slots at all
        assertEquals(HttpStatus.BAD_REQUEST, postRequest("[]").getStatusCode(),
            "empty slot list must be rejected");

        // A past slot
        String past = java.time.Instant.now().minus(java.time.Duration.ofDays(1)).toString();
        assertEquals(HttpStatus.BAD_REQUEST, postRequest("[\"" + past + "\"]").getStatusCode(),
            "past slots must be rejected");

        // Beyond the 30-day window (including mistyped years like 45766)
        String farFuture = java.time.Instant.now().plus(java.time.Duration.ofDays(31)).toString();
        assertEquals(HttpStatus.BAD_REQUEST, postRequest("[\"" + farFuture + "\"]").getStatusCode(),
            "slots beyond 30 days must be rejected");
        assertEquals(HttpStatus.BAD_REQUEST, postRequest("[\"+45766-03-12T05:56:00Z\"]").getStatusCode(),
            "corrupted years must be rejected");

        // Valid request; then the pro must not be able to confirm a time the
        // developer never proposed.
        String s1 = java.time.Instant.now().plus(java.time.Duration.ofDays(3)).toString();
        String s2 = java.time.Instant.now().plus(java.time.Duration.ofDays(4)).toString();
        ResponseEntity<String> created = postRequest("[\"" + s1 + "\",\"" + s2 + "\"]");
        assertEquals(HttpStatus.OK, created.getStatusCode());
        String id = created.getBody().replaceAll(".*\"id\"\\s*:\\s*(\\d+).*", "$1");

        String notProposed = java.time.Instant.now().plus(java.time.Duration.ofDays(5)).toString();
        ResponseEntity<String> badAccept = rest.exchange("/api/sessions/requests/" + id + "/accept",
            HttpMethod.PUT,
            new HttpEntity<>("{\"chosenSlot\":\"" + notProposed + "\",\"mode\":\"VIDEO\"}", bearer(proToken)),
            String.class);
        assertEquals(HttpStatus.BAD_REQUEST, badAccept.getStatusCode(),
            "accepting a never-proposed time must be rejected");

        // Accepting one of the real proposals works and stores the chosen slot.
        ResponseEntity<String> goodAccept = rest.exchange("/api/sessions/requests/" + id + "/accept",
            HttpMethod.PUT,
            new HttpEntity<>("{\"chosenSlot\":\"" + s1 + "\",\"mode\":\"VIDEO\"}", bearer(proToken)),
            String.class);
        assertEquals(HttpStatus.OK, goodAccept.getStatusCode(), "accepting a proposed time must work");
        assertTrue(goodAccept.getBody().contains("ACCEPTED"));
    }

    private ResponseEntity<String> postRequest(String slotsJson) {
        return rest.exchange("/api/sessions/requests", HttpMethod.POST,
            new HttpEntity<>("{\"professionalId\":" + proId + ",\"domain\":\"Backend\",\"durationMin\":45,"
                + "\"proposedSlots\":" + slotsJson + "}", bearer(devToken)),
            String.class);
    }
}
