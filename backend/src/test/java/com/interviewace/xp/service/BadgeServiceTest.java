package com.interviewace.xp.service;

import com.interviewace.ai.AiReportRepository;
import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.AiReport;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import com.interviewace.xp.BadgeRepository;
import com.interviewace.xp.EarnedBadgeRepository;
import com.interviewace.xp.domain.Badge;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Verifies the overhauled badge system end-to-end against the seeded (V29)
 * badge set: one-time badges, repeatable-total (90%+ score), and the
 * reset-aware repeatable streak badges (LeetCode-style re-earning).
 *
 * BadgeService persists awards synchronously (no REQUIRES_NEW), so a
 * @Transactional test can create data and assert on it in the same transaction.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:badgeoverhaul;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class BadgeServiceTest {

    @Autowired BadgeService badgeService;
    @Autowired com.interviewace.user.StatsService stats;
    @Autowired UserRepository users;
    @Autowired DeveloperProfileRepository profiles;
    @Autowired MockSessionRepository sessions;
    @Autowired AiReportRepository reports;
    @Autowired BadgeRepository badges;
    @Autowired EarnedBadgeRepository earned;

    // ── helpers ──────────────────────────────────────────────────────────────
    private User dev(int xp) {
        User u = new User();
        u.setEmail("b-" + UUID.randomUUID() + "@test.local");
        u.setName("Dev");
        u.setRole(Role.DEVELOPER);
        u.setPasswordHash("x");
        u = users.save(u);
        DeveloperProfile p = new DeveloperProfile();
        p.setUserId(u.getId());
        p.setXp(xp);
        profiles.save(p);
        return u;
    }

    private void setStreak(Long userId, int days) {
        DeveloperProfile p = profiles.findById(userId).orElseThrow();
        p.setStreakDays(days);
        profiles.save(p);
    }

    private MockSession interview(User d, SessionType type, User opponent, SessionStatus status) {
        MockSession s = new MockSession();
        s.setSessionType(type);
        s.setDeveloper(d);
        s.setStrangerOpponent(opponent);
        s.setStatus(status);
        s.setDomain("Backend");
        return sessions.save(s);
    }

    private void aiScore(MockSession s, int overall) {
        AiReport r = new AiReport();
        r.setSessionId(s.getId());
        r.setOverallScore(overall);
        r.setSummary("test");
        reports.save(r);
    }

    private int times(Long userId, String slug) {
        Badge b = badges.findBySlug(slug).orElseThrow();
        return earned.findByUserIdAndBadgeId(userId, b.getId()).map(e -> e.getTimesEarned()).orElse(0);
    }
    private int streakRun(Long userId, String slug) {
        Badge b = badges.findBySlug(slug).orElseThrow();
        return earned.findByUserIdAndBadgeId(userId, b.getId()).map(e -> e.getStreakRun()).orElse(0);
    }

    // ── 1. First Interview: one-time ─────────────────────────────────────────
    @Test
    void firstInterview_awardedOnce_onFirstCompletedInterview() {
        User u = dev(0);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(0, times(u.getId(), "first-interview"), "no interviews yet → not earned");

        interview(u, SessionType.AI, null, SessionStatus.COMPLETED);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(1, times(u.getId(), "first-interview"));

        interview(u, SessionType.STRANGER, dev(0), SessionStatus.COMPLETED);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(1, times(u.getId(), "first-interview"), "one-time badge must not increment");
    }

    // ── 2. Only COMPLETED AI/PRO/STRANGER count as interviews ────────────────
    @Test
    void scheduledOrIncompleteSessions_doNotCountAsInterviews() {
        User u = dev(0);
        interview(u, SessionType.AI, null, SessionStatus.SCHEDULED);   // not completed
        interview(u, SessionType.PROFESSIONAL, null, SessionStatus.IN_PROGRESS);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(0, times(u.getId(), "first-interview"), "non-completed sessions are not interviews");
    }

    // ── 3. 100 Interviews: one-time at the threshold ─────────────────────────
    @Test
    void hundredInterviews_awardedAtExactly100() {
        User u = dev(0);
        for (int i = 0; i < 99; i++) interview(u, SessionType.AI, null, SessionStatus.COMPLETED);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(0, times(u.getId(), "interviews-100"), "99 is not enough");

        interview(u, SessionType.AI, null, SessionStatus.COMPLETED); // 100th
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(1, times(u.getId(), "interviews-100"));
    }

    // ── 4. 90%+ Score: repeatable, one per qualifying interview ──────────────
    @Test
    void score90_repeatable_countsEachQualifyingInterview() {
        User u = dev(0);
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 92);
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 95);
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 85); // below 90
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 93);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(3, times(u.getId(), "score-90"), "three interviews scored 90%+");
    }

    // ── 5. THE KEY TEST: 30-Day Streak re-earns after a reset ────────────────
    @Test
    void streak30_repeatable_earnsAgainAfterBreakAndRebuild() {
        User u = dev(0);

        setStreak(u.getId(), 30);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(1, times(u.getId(), "streak-30"), "30-day streak → ×1");

        setStreak(u.getId(), 60);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(2, times(u.getId(), "streak-30"), "continuous 60-day streak → ×2");

        // Streak breaks (resets to 1).
        setStreak(u.getId(), 1);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(2, times(u.getId(), "streak-30"), "count must NOT drop when the streak breaks");
        assertEquals(0, streakRun(u.getId(), "streak-30"), "current-run credit resets on a break");

        // A brand-new 30-day streak earns the badge AGAIN (LeetCode-style).
        setStreak(u.getId(), 30);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(3, times(u.getId(), "streak-30"), "a new 30-day cycle after a reset → ×3");
    }

    // ── 6. 100-Day Streak: repeatable, same mechanics ────────────────────────
    @Test
    void streak100_repeatable_earnsPerCycleAndAgainAfterReset() {
        User u = dev(0);
        setStreak(u.getId(), 200);
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(2, times(u.getId(), "streak-100"), "200 continuous days → ×2");

        setStreak(u.getId(), 1);   // break
        badgeService.checkAndAwardForUser(u.getId());
        setStreak(u.getId(), 100); // rebuild one cycle
        badgeService.checkAndAwardForUser(u.getId());
        assertEquals(3, times(u.getId(), "streak-100"), "new 100-day cycle after reset → ×3");
    }

    // ── 7. Rank badges: permanent one-time ───────────────────────────────────
    @Test
    void rankBadges_awardedByLeaderboardPosition_andArePermanent() {
        User top = dev(10_000); // nobody above → rank #1
        badgeService.checkAndAwardForUser(top.getId());
        assertEquals(1, times(top.getId(), "rank-1"));
        assertEquals(1, times(top.getId(), "top-10"));
        assertEquals(1, times(top.getId(), "top-100"));

        // 10 developers strictly above 'mid' → rank 11: top-100 only.
        for (int i = 0; i < 10; i++) dev(5_000);
        User mid = dev(100);
        badgeService.checkAndAwardForUser(mid.getId());
        assertEquals(0, times(mid.getId(), "rank-1"));
        assertEquals(0, times(mid.getId(), "top-10"), "11th place is not top 10");
        assertEquals(1, times(mid.getId(), "top-100"));

        // Permanence: even if others overtake 'top', the badge stays.
        for (int i = 0; i < 20; i++) dev(50_000);
        badgeService.checkAndAwardForUser(top.getId());
        assertEquals(1, times(top.getId(), "rank-1"), "permanent — never removed when rank drops");
    }

    // ── 8. Repeatable badges never decrement; DTO exposes the count ──────────
    @Test
    void listForUser_exposesRepeatableFlagAndCount() {
        User u = dev(0);
        setStreak(u.getId(), 90); // three 30-day cycles
        badgeService.checkAndAwardForUser(u.getId());

        var dtos = badgeService.listForUser(u.getId());
        var streak30 = dtos.stream().filter(d -> d.slug().equals("streak-30")).findFirst().orElseThrow();
        assertTrue(streak30.repeatable());
        assertTrue(streak30.earned());
        assertEquals(3, streak30.timesEarned());

        var firstInterview = dtos.stream().filter(d -> d.slug().equals("first-interview")).findFirst().orElseThrow();
        assertFalse(firstInterview.repeatable());
    }

    // ── 9. Profile/Dashboard "Badges Earned" sums repeatable earns ───────────
    @Test
    void profileBadgeCount_sumsRepeatableEarns_notDistinctTypes() {
        User u = dev(0);
        setStreak(u.getId(), 60); // streak-30 ×2 (streak-100 stays 0)
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 92);
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 95);
        aiScore(interview(u, SessionType.AI, null, SessionStatus.COMPLETED), 93); // score-90 ×3, first-interview ×1
        badgeService.checkAndAwardForUser(u.getId());

        // 3 distinct badge types earned, but 2 + 3 + 1 = 6 total achievements.
        assertEquals(6, stats.statsFor(u.getId()).badgesEarned().intValue(),
            "Badges Earned must sum repeatable earns, not count distinct types");
    }
}
