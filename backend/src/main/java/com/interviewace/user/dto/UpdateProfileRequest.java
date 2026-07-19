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
    // One-way latch set by the onboarding wizard's final submit — gates the
    // profile's visibility in the admin directory.
    Boolean onboardingCompleted,
    @Size(max = 300) String linkedinUrl,
    @Size(max = 300) String githubUrl,
    @Size(max = 300) String portfolioUrl,
    @Size(max = 100) String razorpayAccountId,
    // ── Professional payout destination (phase-1 manual settlements) ──
    @Size(max = 100) String upiId,
    @Pattern(regexp = "^(\\d{9,19})?$", message = "Account number must be 9-19 digits") String bankAccountNumber,
    @Pattern(regexp = "^([A-Za-z]{4}0[A-Za-z0-9]{6})?$", message = "Enter a valid IFSC (e.g. HDFC0001234)") String bankIfsc,
    @Size(max = 120) String accountHolderName,
    @Pattern(regexp = "^(UPI|BANK)?$", message = "Preferred payout method must be UPI or BANK") String preferredPayoutMethod,
    Set<@Size(max = 80) String> skills,
    Set<@Size(max = 40) String> languages,
    // All domains the user selected (the single `domain` field above stays the
    // profile's primary one). For professionals the full set persists as their
    // bookable focus areas; custom entries never enter the shared catalog.
    Set<@Size(max = 40) String> domains,
    // ── Developer personal fields (exact ranges enforced in UserService) ──
    @Past(message = "Date of birth can't be in the future") LocalDate dateOfBirth,
    @Pattern(regexp = "^(\\d{10})?$", message = "Mobile number must be exactly 10 digits") String phone,
    @Min(value = 1950, message = "Graduation year must be 1950 or later") Integer graduationYear,
    @Size(max = 10) String cgpa
) {}
