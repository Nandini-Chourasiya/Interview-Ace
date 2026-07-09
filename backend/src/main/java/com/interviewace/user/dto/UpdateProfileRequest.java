package com.interviewace.user.dto;

import jakarta.validation.constraints.Size;

import java.util.Set;

public record UpdateProfileRequest(
    @Size(max = 120) String name,
    @Size(max = 160) String headline,
    @Size(max = 2000) String bio,
    @Size(max = 160) String targetRole,
    @Size(max = 40) String currentLevel,
    @Size(max = 40) String domain,
    @Size(max = 120) String company,
    Integer experienceYears,
    Integer hourlyRatePaise,
    Boolean available,
    @Size(max = 300) String linkedinUrl,
    @Size(max = 300) String githubUrl,
    @Size(max = 300) String portfolioUrl,
    @Size(max = 100) String razorpayAccountId,
    Set<@Size(max = 80) String> skills,
    Set<@Size(max = 40) String> languages
) {}
