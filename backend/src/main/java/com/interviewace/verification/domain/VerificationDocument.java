package com.interviewace.verification.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * One uploaded verification document. Stored in PRIVATE storage — filePath is
 * relative to the private root and is only ever streamed through the
 * authenticated download endpoint (owner or admin). Each document carries its
 * own review status instead of one flag for everything.
 */
@Entity
@Table(name = "verification_document")
public class VerificationDocument {

    public enum Type {
        RESUME,
        // ── Employment proofs: at least ONE of these is required to submit ──
        COMPANY_ID,
        OFFER_LETTER,
        EXPERIENCE_LETTER,
        RELIEVING_LETTER,
        SALARY_SLIP,        // salary figure may be redacted by the uploader
        OFFICIAL_EMAIL,     // screenshot/proof of an official company email
        // ── Optional extras ──
        CERTIFICATE,
        OTHER
    }

    /** The types that satisfy the "at least one employment proof" rule. */
    public static final java.util.Set<Type> EMPLOYMENT_PROOFS = java.util.Set.of(
        Type.COMPANY_ID, Type.OFFER_LETTER, Type.EXPERIENCE_LETTER,
        Type.RELIEVING_LETTER, Type.SALARY_SLIP, Type.OFFICIAL_EMAIL);

    public boolean isEmploymentProof() {
        return EMPLOYMENT_PROOFS.contains(docType);
    }

    public enum Status { PENDING, VERIFIED, REJECTED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "professional_id", nullable = false)
    private Long professionalId;

    @Column(name = "request_id")
    private Long requestId;

    @Enumerated(EnumType.STRING)
    @Column(name = "doc_type", nullable = false, length = 30)
    private Type docType;

    @Column(name = "original_name", length = 255)
    private String originalName;

    @Column(name = "content_type", length = 100)
    private String contentType;

    @Column(name = "file_path", nullable = false, length = 500)
    private String filePath;

    /** SHA-256 of the bytes — powers "same resume already uploaded" detection. */
    @Column(name = "content_hash", length = 64)
    private String contentHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Column(length = 300)
    private String note;

    @CreationTimestamp
    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private Instant uploadedAt;

    protected VerificationDocument() {}

    public VerificationDocument(Long professionalId, Long requestId, Type docType,
                                String originalName, String contentType,
                                String filePath, String contentHash) {
        this.professionalId = professionalId;
        this.requestId = requestId;
        this.docType = docType;
        this.originalName = originalName;
        this.contentType = contentType;
        this.filePath = filePath;
        this.contentHash = contentHash;
    }

    public Long getId() { return id; }
    public Long getProfessionalId() { return professionalId; }
    public Long getRequestId() { return requestId; }
    public void setRequestId(Long requestId) { this.requestId = requestId; }
    public Type getDocType() { return docType; }
    public String getOriginalName() { return originalName; }
    public String getContentType() { return contentType; }
    public String getFilePath() { return filePath; }
    public String getContentHash() { return contentHash; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Instant getUploadedAt() { return uploadedAt; }
}
