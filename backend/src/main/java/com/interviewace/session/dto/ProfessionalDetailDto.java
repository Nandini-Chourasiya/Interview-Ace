package com.interviewace.session.dto;

import java.math.BigDecimal;
import java.util.Set;

public record ProfessionalDetailDto(
    Long id,
    String name,
    String avatarUrl,
    String headline,
    String bio,
    String company,
    String domain,
    Integer experienceYears,
    Integer hourlyRatePaise,
    BigDecimal rating,
    Integer reviewCount,
    Integer responseRatePct,
    Integer avgResponseMin,
    boolean verified,
    boolean available,
    String linkedinUrl,
    String githubUrl,
    String portfolioUrl,
    Set<String> skills,
    Set<String> languages,
    // Focus areas picked at onboarding — drives the booking form's options.
    Set<String> domains
) {}
