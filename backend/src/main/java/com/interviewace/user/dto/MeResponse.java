package com.interviewace.user.dto;

import com.interviewace.user.domain.Role;

import java.util.Set;

public record MeResponse(
    Long id,
    String email,
    String name,
    Role role,
    String avatarUrl,
    DeveloperBlock developer,
    ProfessionalBlock professional
) {
    public record DeveloperBlock(
        String headline,
        String bio,
        String targetRole,
        String currentLevel,
        String domain,
        String resumeUrl,
        String linkedinUrl,
        String githubUrl,
        String portfolioUrl,
        Integer xp,
        Integer level,
        Integer streakDays,
        Integer totalSessions,
        Set<String> skills,
        Set<String> languages,
        java.time.LocalDate dateOfBirth,
        String phone,
        Integer graduationYear,
        String cgpa
    ) {}

    public record ProfessionalBlock(
        String headline,
        String bio,
        String company,
        String domain,
        Integer experienceYears,
        Integer hourlyRatePaise,
        java.math.BigDecimal ratingAvg,
        Integer reviewCount,
        Integer responseRatePct,
        Integer avgResponseMin,
        boolean verified,
        boolean available,
        String linkedinUrl,
        String githubUrl,
        String portfolioUrl,
        String razorpayAccountId,
        Set<String> skills,
        Set<String> languages,
        // Own payout destination — only ever serialized to the profile owner.
        String upiId,
        String bankAccountNumber,
        String bankIfsc,
        String accountHolderName,
        String preferredPayoutMethod,
        boolean payoutVerified
    ) {}
}
