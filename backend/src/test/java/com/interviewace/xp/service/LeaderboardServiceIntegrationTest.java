package com.interviewace.xp.service;

import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import com.interviewace.xp.XpEventRepository;
import com.interviewace.xp.domain.XpEvent;
import com.interviewace.xp.dto.LeaderboardEntryDto;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Exercises the windowed-leaderboard JPQL (aggregate + joins + LIMIT pushed
 * into SQL) against a real database so a query regression fails in CI rather
 * than at runtime.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:lbtest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class LeaderboardServiceIntegrationTest {

    @Autowired LeaderboardService leaderboard;
    @Autowired UserRepository users;
    @Autowired DeveloperProfileRepository profiles;
    @Autowired XpEventRepository events;

    private Long addDeveloper(String name, String domain) {
        User u = new User();
        u.setEmail(name.toLowerCase() + "@test.local");
        u.setName(name);
        u.setRole(Role.DEVELOPER);
        u.setPasswordHash("x");
        users.save(u);
        DeveloperProfile p = new DeveloperProfile();
        p.setUserId(u.getId());
        p.setDomain(domain);
        p.setXp(0);
        p.setLevel(1);
        profiles.save(p);
        return u.getId();
    }

    @Test
    void topSince_ranksByWindowXp_withDomainFilterAndLimit() {
        Long alice = addDeveloper("Alice", "Frontend");
        Long bob = addDeveloper("Bob", "Backend");
        Long cara = addDeveloper("Cara", "Frontend");

        events.save(new XpEvent(alice, 50, "test"));
        events.save(new XpEvent(alice, 30, "test"));   // Alice: 80
        events.save(new XpEvent(bob, 100, "test"));    // Bob: 100
        events.save(new XpEvent(cara, 60, "test"));    // Cara: 60

        Instant since = Instant.now().minusSeconds(3600);

        List<LeaderboardEntryDto> all = leaderboard.topSince(null, since, 10, null);
        assertEquals(3, all.size());
        assertEquals(bob, all.get(0).userId());
        assertEquals(100, all.get(0).xp());
        assertEquals(alice, all.get(1).userId());
        assertEquals(cara, all.get(2).userId());

        // Domain filter applied in SQL
        List<LeaderboardEntryDto> fe = leaderboard.topSince("frontend", since, 10, null);
        assertEquals(2, fe.size());
        assertEquals(alice, fe.get(0).userId());
        assertEquals(cara, fe.get(1).userId());

        // LIMIT applied in SQL
        assertEquals(1, leaderboard.topSince(null, since, 1, null).size());
    }
}
