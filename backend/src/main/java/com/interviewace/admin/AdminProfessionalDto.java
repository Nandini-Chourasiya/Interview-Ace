package com.interviewace.admin;

import java.time.Instant;

/** One row in the admin approval queue / directory. */
public record AdminProfessionalDto(
    Long id,
    String name,
    String email,
    String avatarUrl,
    String headline,
    String company,
    String domain,
    Integer experienceYears,
    Integer hourlyRatePaise,
    String linkedinUrl,
    boolean verified,
    Instant registeredAt
) {}
