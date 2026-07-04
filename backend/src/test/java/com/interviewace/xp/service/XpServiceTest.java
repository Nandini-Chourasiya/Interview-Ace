package com.interviewace.xp.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Level curve: level N requires sum_{i=1..N-1}(i*200) cumulative XP.
 * Level 1 = 0–199, Level 2 = 200–599, Level 3 = 600–1199, Level 4 = 1200–1999.
 */
class XpServiceTest {

    @Test
    void levelBoundaries() {
        assertEquals(1, XpService.levelForXp(0));
        assertEquals(1, XpService.levelForXp(199));
        assertEquals(2, XpService.levelForXp(200));
        assertEquals(2, XpService.levelForXp(599));
        assertEquals(3, XpService.levelForXp(600));
        assertEquals(3, XpService.levelForXp(1199));
        assertEquals(4, XpService.levelForXp(1200));
        assertEquals(4, XpService.levelForXp(1999));
        assertEquals(5, XpService.levelForXp(2000));
    }

    @Test
    void xpToNextLevelAtBoundaries() {
        assertEquals(200, XpService.xpToNextLevel(0));      // level 1 → 2 at 200
        assertEquals(1, XpService.xpToNextLevel(199));
        assertEquals(400, XpService.xpToNextLevel(200));    // level 2 → 3 at 600
        assertEquals(1, XpService.xpToNextLevel(1199));     // level 3 → 4 at 1200
    }

    @Test
    void levelIsMonotonicNonDecreasing() {
        int prev = 1;
        for (int xp = 0; xp <= 20_000; xp += 37) {
            int level = XpService.levelForXp(xp);
            assertTrue(level >= prev, "level regressed at xp=" + xp);
            prev = level;
        }
    }
}
