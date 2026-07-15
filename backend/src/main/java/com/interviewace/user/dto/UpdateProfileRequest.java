package com.interviewace.user.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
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
    Set<@Size(max = 40) String> languages,
    // ── Developer personal fields (exact ranges enforced in UserService) ──
    @Past(message = "Date of birth can't be in the future") LocalDate dateOfBirth,
    @Pattern(regexp = "^(\\d{10})?$", message = "Mobile number must be exactly 10 digits") String phone,
    @Min(value = 1950, message = "Graduation year must be 1950 or later") Integer graduationYear,
    @Size(max = 10) String cgpa
) {}
