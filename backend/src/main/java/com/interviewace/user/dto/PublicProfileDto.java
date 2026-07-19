package com.interviewace.user.dto;

import java.math.BigDecimal;
import java.util.Set;

/**
 * Role-agnostic public view of any user's profile, so a professional can view
 * the developer who requested a session (and vice versa). Carries only fields
 * that are safe to show to other signed-in users — never personal data like
 * phone, date of birth or payout details.
 */
public record PublicProfileDto(
    Long id,
    String name,
    String avatarUrl,
    String role,
    String headline,
    String bio,
    String domain,
    Set<String> skills,
    Set<String> languages,
    String linkedinUrl,
    String githubUrl,
    String portfolioUrl,
    // Developer stats (null for professionals)
    Integer level,
    Integer xp,
    Integer streakDays,
    Integer totalSessions,
    String currentLevel,
    // Professional extras (null for developers)
    String company,
    Integer experienceYears,
    Integer hourlyRatePaise,
    BigDecimal rating,
    Integer reviewCount,
    Boolean verified
) {}
