package com.interviewace.xp.dto;

import com.interviewace.xp.domain.Badge;

import java.time.Instant;

public record BadgeDto(
    Long id,
    String slug,
    String name,
    String description,
    String icon,
    String color,
    boolean earned,
    Instant earnedAt,
    boolean repeatable,
    int timesEarned   // how many times earned (0 if not earned; >1 for repeatable badges)
) {
    public static BadgeDto of(Badge b, boolean earned, Instant earnedAt, int timesEarned) {
        return new BadgeDto(b.getId(), b.getSlug(), b.getName(), b.getDescription(),
            b.getIcon(), b.getColor(), earned, earnedAt, b.isRepeatable(), timesEarned);
    }
}
