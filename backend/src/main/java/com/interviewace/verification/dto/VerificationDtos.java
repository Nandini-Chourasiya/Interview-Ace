package com.interviewace.verification.dto;

import java.time.Instant;
import java.util.List;

/** DTOs for the verification system. Internal notes only appear in Admin* records. */
public final class VerificationDtos {

    private VerificationDtos() {}

    /** One document. `duplicate` is admin-only (null in the professional view). */
    public record DocumentDto(Long id, String type, String originalName, String status,
                              String note, Instant uploadedAt, Boolean duplicate) {}

    public record EventDto(String type, String detail, String actor, Instant at) {}

    /** The professional's own view — never contains internal notes. */
    public record MeDto(
        String status,
        String reason,              // latest decision reason, if any
        Instant verifiedAt,
        Instant expiresAt,
        int estimatedReviewDays,
        boolean canSubmit,          // requirements met + no open review
        boolean hasResume,          // exactly one resume uploaded (mandatory)
        boolean hasEmploymentProof, // at least one employment-proof document
        List<DocumentDto> documents,
        List<EventDto> timeline
    ) {}

    /** One review cycle — internal note included (admin-only DTO). */
    public record AdminRequestDto(Long id, String status, String company, String reason,
                                  String internalNote, Integer riskScore,
                                  Instant submittedAt, Instant decidedAt) {}

    /** Full admin review screen for one professional. */
    public record AdminDetailDto(
        Long professionalId,
        String name,
        String email,
        String company,
        String linkedinUrl,
        String status,
        Instant verifiedAt,
        Instant expiresAt,
        boolean duplicateLinkedIn,          // same LinkedIn on another account
        List<AdminRequestDto> requests,     // full history, newest first
        List<DocumentDto> documents,
        List<EventDto> timeline
    ) {}

    public record AnalyticsDto(
        long pending, long underReview, long additionalDocs,
        long verified, long rejected, long suspended, long expired,
        double avgReviewDays
    ) {}

    public record BulkResultDto(List<Long> succeeded, List<Long> failed) {}
}
