package com.interviewace.session.dto;

import java.math.BigDecimal;
import java.util.Set;

public record ProfessionalCardDto(
    Long id,
    String name,
    String avatarUrl,
    String headline,
    String company,
    String domain,
    Integer experienceYears,
    Integer hourlyRatePaise,
    BigDecimal rating,
    Integer reviewCount,
    boolean verified,
    boolean available,
    boolean online,
    Set<String> skills,
    Integer responseRatePct,
    Integer avgResponseMin
) {}
