package com.interviewace.verification.service;

import com.interviewace.common.ApiException;
import com.interviewace.common.mail.Mailer;
import com.interviewace.files.FileStorageService;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import com.interviewace.verification.VerificationDocumentRepository;
import com.interviewace.verification.VerificationEventRepository;
import com.interviewace.verification.VerificationRequestRepository;
import com.interviewace.verification.domain.VerificationDocument;
import com.interviewace.verification.domain.VerificationEvent;
import com.interviewace.verification.domain.VerificationRequest;
import com.interviewace.verification.domain.VerificationStatus;
import com.interviewace.verification.dto.VerificationDtos.*;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

/**
 * Professional verification: rich status lifecycle, request history (append,
 * never overwrite), per-document review, event timeline, expiry, company-change
 * re-review, duplicate detection and admin decisions with internal + visible
 * notes. The legacy profile.verified boolean stays the single gate every other
 * module reads and is kept in sync here (verified == status VERIFIED).
 */
@Service
@Transactional
public class VerificationService {

    private static final Logger log = LoggerFactory.getLogger(VerificationService.class);
    private static final int MAX_DOCUMENTS = 20;

    private final VerificationRequestRepository requests;
    private final VerificationDocumentRepository documents;
    private final VerificationEventRepository events;
    private final ProfessionalProfileRepository profiles;
    private final UserRepository users;
    private final FileStorageService files;
    private final NotificationService notifications;
    private final Mailer mailer;
    private final EntityManager em;

    private final int expiryDays;            // env default; DB setting overrides
    private final int fallbackReviewDays;    // env default; DB setting overrides
    private final com.interviewace.settings.PlatformSettingsService settings;

    public VerificationService(VerificationRequestRepository requests,
                               VerificationDocumentRepository documents,
                               VerificationEventRepository events,
                               ProfessionalProfileRepository profiles,
                               UserRepository users,
                               FileStorageService files,
                               NotificationService notifications,
                               Mailer mailer,
                               EntityManager em,
                               @Value("${interviewace.verification.expiry-days:730}") int expiryDays,
                               @Value("${interviewace.verification.estimated-review-days:2}") int fallbackReviewDays,
                               com.interviewace.settings.PlatformSettingsService settings) {
        this.requests = requests;
        this.documents = documents;
        this.events = events;
        this.profiles = profiles;
        this.users = users;
        this.files = files;
        this.notifications = notifications;
        this.mailer = mailer;
        this.em = em;
        this.expiryDays = expiryDays;
        this.fallbackReviewDays = fallbackReviewDays;
        this.settings = settings;
    }

    /** Verification validity window in days — DB override wins over the env default. */
    private int effExpiryDays() {
        return settings.getInt(com.interviewace.settings.PlatformSettingsService.VERIFICATION_EXPIRY_DAYS, expiryDays);
    }

    /* ─────────────── professional side ─────────────── */

    @Transactional(readOnly = true)
    public MeDto me(Long proId) {
        ProfessionalProfile p = loadProfile(proId);
        List<VerificationDocument> docs = documents.findByProfessionalIdOrderByUploadedAtDesc(proId);
        // Latest decision reason (visible); internal notes never leave the admin API.
        String reason = requests.findByProfessionalIdOrderBySubmittedAtDesc(proId).stream()
            .map(VerificationRequest::getReason)
            .filter(r -> r != null && !r.isBlank())
            .findFirst().orElse(null);
        boolean openReview = requests
            .findFirstByProfessionalIdAndDecidedAtIsNullOrderBySubmittedAtDesc(proId).isPresent();
        long resumes = docs.stream().filter(d -> d.getDocType() == VerificationDocument.Type.RESUME).count();
        boolean hasResume = resumes == 1;
        boolean hasEmploymentProof = docs.stream().anyMatch(VerificationDocument::isEmploymentProof);
        boolean canSubmit = hasResume && hasEmploymentProof
            && p.getVerificationStatus() != VerificationStatus.VERIFIED
            && p.getVerificationStatus() != VerificationStatus.SUSPENDED
            && !openReview;
        return new MeDto(
            p.getVerificationStatus().name(),
            reason,
            p.getVerifiedAt(),
            p.getVerificationExpiresAt(),
            estimatedReviewDays(),
            canSubmit,
            hasResume,
            hasEmploymentProof,
            docs.stream().map(d -> toDto(d, null)).toList(),
            timeline(proId)
        );
    }

    /** Upload one document. Re-uploading after "additional documents required"
     *  automatically moves the review back to UNDER_REVIEW. */
    public DocumentDto upload(Long proId, String type, MultipartFile file) {
        ProfessionalProfile p = loadProfile(proId);
        if (documents.countByProfessionalId(proId) >= MAX_DOCUMENTS) {
            throw ApiException.badRequest("Document limit reached (" + MAX_DOCUMENTS + ") — remove outdated files first");
        }
        VerificationDocument.Type docType;
        try {
            docType = VerificationDocument.Type.valueOf(type == null ? "OTHER" : type.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("Unknown document type: " + type);
        }
        String hash = sha256(file);
        String path = files.saveVerificationDocument(proId, file);
        Long requestId = requests.findFirstByProfessionalIdAndDecidedAtIsNullOrderBySubmittedAtDesc(proId)
            .map(VerificationRequest::getId).orElse(null);
        VerificationDocument doc = documents.save(new VerificationDocument(
            proId, requestId, docType, file.getOriginalFilename(), file.getContentType(), path, hash));
        event(proId, requestId, "DOCUMENT_UPLOADED", docType.name() + " · " + safe(file.getOriginalFilename()), "PROFESSIONAL");

        // Duplicate bytes from another account? Record it for the admin review.
        List<VerificationDocument> dups = documents.findByContentHashAndProfessionalIdNot(hash, proId);
        if (!dups.isEmpty()) {
            event(proId, requestId, "DUPLICATE_DOCUMENT_FLAGGED",
                "Identical file already uploaded by user #" + dups.get(0).getProfessionalId(), "SYSTEM");
        }

        // Additional-documents loop: uploading sends the case back to review.
        if (p.getVerificationStatus() == VerificationStatus.ADDITIONAL_DOCUMENT_REQUIRED) {
            setStatus(p, VerificationStatus.UNDER_REVIEW);
            requests.findFirstByProfessionalIdAndDecidedAtIsNullOrderBySubmittedAtDesc(proId).ifPresent(r -> {
                r.setStatus(VerificationStatus.UNDER_REVIEW);
                requests.save(r);
            });
            event(proId, requestId, "RESUBMITTED", "Documents re-uploaded — back to review", "PROFESSIONAL");
            notify(proId, "Documents received", "Your documents were received — your verification is back under review.");
        }
        return toDto(doc, null);
    }

    /** Submit (or re-submit) for review. Creates a NEW request row — history is kept. */
    public MeDto submit(Long proId) {
        ProfessionalProfile p = loadProfile(proId);
        if (p.getVerificationStatus() == VerificationStatus.VERIFIED) {
            throw ApiException.badRequest("You are already verified");
        }
        if (p.getVerificationStatus() == VerificationStatus.SUSPENDED) {
            throw ApiException.badRequest("Your account is suspended — contact support");
        }
        if (requests.findFirstByProfessionalIdAndDecidedAtIsNullOrderBySubmittedAtDesc(proId).isPresent()) {
            throw ApiException.badRequest("A review is already in progress");
        }
        List<VerificationDocument> docs = documents.findByProfessionalIdOrderByUploadedAtDesc(proId);
        // ── Backend-enforced submission requirements (real-world model): ──
        //   exactly one resume  AND  at least one employment proof
        //   (company ID / offer letter / experience letter / relieving letter /
        //    salary slip / official-email proof). Certificates etc. stay optional.
        long resumes = docs.stream().filter(d -> d.getDocType() == VerificationDocument.Type.RESUME).count();
        if (resumes == 0) {
            throw ApiException.badRequest("Please upload your resume before submitting.");
        }
        if (resumes > 1) {
            throw ApiException.badRequest("Please keep exactly one resume — remove the extra copies first.");
        }
        if (docs.stream().noneMatch(VerificationDocument::isEmploymentProof)) {
            throw ApiException.badRequest("Please upload at least one employment verification document.");
        }
        VerificationRequest req = requests.save(new VerificationRequest(proId, p.getCompany()));
        // Attach any not-yet-attached documents to this cycle.
        for (VerificationDocument d : docs) {
            if (d.getRequestId() == null) { d.setRequestId(req.getId()); documents.save(d); }
        }
        setStatus(p, VerificationStatus.UNDER_REVIEW);
        event(proId, req.getId(), "SUBMITTED", "Verification submitted for review", "PROFESSIONAL");
        notify(proId, "Verification submitted",
            "Your verification was submitted — estimated review time is " + estimatedReviewDays() + " days.");
        email(proId, "Verification submitted — InterviewAce",
            "we received your verification request. Estimated review time: " + estimatedReviewDays() + " days.");
        return me(proId);
    }

    /**
     * Owner removes one of their documents (e.g. to replace a duplicate resume).
     * Blocked once the document was individually verified, or while the profile
     * itself is VERIFIED — reviewed evidence can't quietly disappear.
     */
    public void deleteDocument(Long proId, Long docId) {
        ProfessionalProfile p = loadProfile(proId);
        VerificationDocument doc = documents.findById(docId)
            .orElseThrow(() -> ApiException.notFound("Document"));
        if (!doc.getProfessionalId().equals(proId)) {
            throw ApiException.forbidden("You can't delete this document");
        }
        if (doc.getStatus() == VerificationDocument.Status.VERIFIED
            || p.getVerificationStatus() == VerificationStatus.VERIFIED) {
            throw ApiException.badRequest("Verified evidence can't be deleted — contact support if it must change");
        }
        files.deletePrivateFile(doc.getFilePath());
        documents.delete(doc);
        event(proId, doc.getRequestId(), "DOCUMENT_DELETED",
            doc.getDocType().name() + " · " + safe(doc.getOriginalName()), "PROFESSIONAL");
    }

    /** Stream a document — strictly the owner or an admin (never public). */
    @Transactional(readOnly = true)
    public VerificationDocument loadDocumentForAccess(Long requesterId, boolean isAdmin, Long docId) {
        VerificationDocument doc = documents.findById(docId)
            .orElseThrow(() -> ApiException.notFound("Document"));
        if (!isAdmin && !doc.getProfessionalId().equals(requesterId)) {
            throw ApiException.forbidden("You can't access this document");
        }
        return doc;
    }

    public byte[] documentBytes(VerificationDocument doc) {
        return files.readPrivateFile(doc.getFilePath());
    }

    /* ─────────────── admin side ─────────────── */

    @Transactional(readOnly = true)
    public AdminDetailDto adminDetail(Long proId) {
        ProfessionalProfile p = loadProfile(proId);
        User u = users.findById(proId).orElseThrow(() -> ApiException.notFound("Professional"));
        boolean dupLinkedIn = p.getLinkedinUrl() != null && !p.getLinkedinUrl().isBlank()
            && ((Number) em.createQuery(
                    "SELECT COUNT(x) FROM ProfessionalProfile x WHERE lower(x.linkedinUrl) = :url AND x.userId <> :id")
                .setParameter("url", p.getLinkedinUrl().toLowerCase().trim())
                .setParameter("id", proId)
                .getSingleResult()).longValue() > 0;
        List<AdminRequestDto> reqDtos = requests.findByProfessionalIdOrderBySubmittedAtDesc(proId).stream()
            .map(r -> new AdminRequestDto(r.getId(), r.getStatus().name(), r.getCompany(), r.getReason(),
                r.getInternalNote(), r.getRiskScore(), r.getSubmittedAt(), r.getDecidedAt()))
            .toList();
        List<DocumentDto> docDtos = documents.findByProfessionalIdOrderByUploadedAtDesc(proId).stream()
            .map(d -> toDto(d, !documents.findByContentHashAndProfessionalIdNot(d.getContentHash(), proId).isEmpty()))
            .toList();
        return new AdminDetailDto(proId, u.getName(), u.getEmail(), p.getCompany(), p.getLinkedinUrl(),
            p.getVerificationStatus().name(), p.getVerifiedAt(), p.getVerificationExpiresAt(),
            dupLinkedIn, reqDtos, docDtos, timeline(proId));
    }

    /**
     * Admin decision. action: APPROVE | REJECT | REQUEST_DOCUMENTS | SUSPEND.
     * reason is shown to the professional; internalNote is admin-only. A cycle
     * with no open request (legacy approve, company change) gets one created so
     * the history stays complete.
     */
    public AdminDetailDto decide(Long proId, String action, String reason, String internalNote) {
        ProfessionalProfile p = loadProfile(proId);
        VerificationRequest req = requests
            .findFirstByProfessionalIdAndDecidedAtIsNullOrderBySubmittedAtDesc(proId)
            .orElseGet(() -> requests.save(new VerificationRequest(proId, p.getCompany())));
        if (reason != null && !reason.isBlank()) req.setReason(reason.trim());
        if (internalNote != null && !internalNote.isBlank()) req.setInternalNote(internalNote.trim());

        switch (action == null ? "" : action.trim().toUpperCase()) {
            case "APPROVE" -> {
                req.setStatus(VerificationStatus.VERIFIED);
                req.setDecidedAt(Instant.now());
                setStatus(p, VerificationStatus.VERIFIED);
                p.setVerifiedAt(Instant.now());
                p.setVerificationExpiresAt(Instant.now().plus(Duration.ofDays(effExpiryDays())));
                event(proId, req.getId(), "APPROVED", reason, "ADMIN");
                notify(proId, "Verification approved 🎉",
                    "You're verified — you now appear in developer search and can accept requests.");
                email(proId, "You're verified — InterviewAce",
                    "your professional verification was approved. You're now visible to developers.");
            }
            case "REJECT" -> {
                req.setStatus(VerificationStatus.REJECTED);
                req.setDecidedAt(Instant.now());
                setStatus(p, VerificationStatus.REJECTED);
                event(proId, req.getId(), "REJECTED", reason, "ADMIN");
                notify(proId, "Verification rejected",
                    reason == null || reason.isBlank()
                        ? "Your verification was rejected. You can fix the issues and resubmit."
                        : reason.trim());
                email(proId, "Verification update — InterviewAce",
                    "your verification was rejected"
                    + (reason == null || reason.isBlank() ? "." : ": " + reason.trim())
                    + " You can upload new documents and resubmit any time.");
            }
            case "REQUEST_DOCUMENTS" -> {
                req.setStatus(VerificationStatus.ADDITIONAL_DOCUMENT_REQUIRED); // cycle stays open
                setStatus(p, VerificationStatus.ADDITIONAL_DOCUMENT_REQUIRED);
                event(proId, req.getId(), "ADDITIONAL_DOCUMENTS_REQUESTED", reason, "ADMIN");
                notify(proId, "Additional documents required",
                    reason == null || reason.isBlank() ? "Please upload additional verification documents." : reason.trim());
                email(proId, "Additional documents required — InterviewAce",
                    "we need more documents to verify you"
                    + (reason == null || reason.isBlank() ? "." : ": " + reason.trim()));
            }
            case "SUSPEND" -> {
                req.setStatus(VerificationStatus.SUSPENDED);
                req.setDecidedAt(Instant.now());
                setStatus(p, VerificationStatus.SUSPENDED);
                event(proId, req.getId(), "SUSPENDED", reason, "ADMIN");
                notify(proId, "Account suspended",
                    reason == null || reason.isBlank() ? "Your professional account was suspended." : reason.trim());
            }
            default -> throw ApiException.badRequest("Unknown action: " + action);
        }
        requests.save(req);
        return adminDetail(proId);
    }

    /** Per-document review: VERIFIED or REJECTED, with an optional note. */
    public DocumentDto reviewDocument(Long docId, String status, String note) {
        VerificationDocument doc = documents.findById(docId)
            .orElseThrow(() -> ApiException.notFound("Document"));
        VerificationDocument.Status st;
        try {
            st = VerificationDocument.Status.valueOf(status == null ? "" : status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("Document status must be VERIFIED or REJECTED");
        }
        doc.setStatus(st);
        if (note != null && !note.isBlank()) doc.setNote(note.trim());
        documents.save(doc);
        event(doc.getProfessionalId(), doc.getRequestId(),
            st == VerificationDocument.Status.VERIFIED ? "DOCUMENT_VERIFIED" : "DOCUMENT_REJECTED",
            doc.getDocType().name() + (note == null || note.isBlank() ? "" : " · " + note.trim()), "ADMIN");
        return toDto(doc, null);
    }

    /** Bulk approve/reject — each id independently; one bad id doesn't stop the rest. */
    public BulkResultDto bulk(List<Long> ids, String action, String reason, String internalNote) {
        List<Long> ok = new ArrayList<>(), failed = new ArrayList<>();
        for (Long id : ids == null ? List.<Long>of() : ids) {
            try {
                decide(id, action, reason, internalNote);
                ok.add(id);
            } catch (Exception e) {
                log.warn("Bulk {} failed for professional {}: {}", action, id, e.getMessage());
                failed.add(id);
            }
        }
        return new BulkResultDto(ok, failed);
    }

    @Transactional(readOnly = true)
    public AnalyticsDto analytics() {
        return new AnalyticsDto(
            countProfiles(VerificationStatus.PENDING),
            countProfiles(VerificationStatus.UNDER_REVIEW),
            countProfiles(VerificationStatus.ADDITIONAL_DOCUMENT_REQUIRED),
            countProfiles(VerificationStatus.VERIFIED),
            countProfiles(VerificationStatus.REJECTED),
            countProfiles(VerificationStatus.SUSPENDED),
            countProfiles(VerificationStatus.EXPIRED),
            avgReviewDays()
        );
    }

    /* ─────────────── system hooks ─────────────── */

    /**
     * Called by UserService when a verified professional changes their company:
     * they must not silently remain verified — back to review, new cycle.
     */
    public void onCompanyChanged(Long proId, String oldCompany, String newCompany) {
        ProfessionalProfile p = profiles.findById(proId).orElse(null);
        if (p == null || p.getVerificationStatus() != VerificationStatus.VERIFIED) return;
        setStatus(p, VerificationStatus.UNDER_REVIEW);
        VerificationRequest req = requests.save(new VerificationRequest(proId, newCompany));
        req.setReason("Company changed (" + safe(oldCompany) + " → " + safe(newCompany) + ") — re-verification required");
        requests.save(req);
        event(proId, req.getId(), "COMPANY_CHANGED",
            safe(oldCompany) + " → " + safe(newCompany), "SYSTEM");
        notify(proId, "Re-verification required",
            "You changed your company — your verification needs a fresh review. Upload current employment proof.");
        email(proId, "Re-verification required — InterviewAce",
            "you changed your company, so your verification needs a fresh review. Please upload your latest employment proof.");
    }

    /** Daily sweep: verifications past their expiry lapse to EXPIRED. */
    @Scheduled(fixedDelay = 6 * 3600 * 1000L, initialDelay = 120_000)
    public void expireLapsedVerifications() {
        Instant now = Instant.now();
        @SuppressWarnings("unchecked")
        List<ProfessionalProfile> lapsed = em.createQuery(
                "SELECT p FROM ProfessionalProfile p WHERE p.verificationStatus = :st AND p.verificationExpiresAt < :now")
            .setParameter("st", VerificationStatus.VERIFIED)
            .setParameter("now", now)
            .getResultList();
        for (ProfessionalProfile p : lapsed) {
            setStatus(p, VerificationStatus.EXPIRED);
            event(p.getUserId(), null, "EXPIRED",
                "Verification expired after " + effExpiryDays() + " days", "SYSTEM");
            notify(p.getUserId(), "Verification expired",
                "Your verification has expired — upload your latest employment proof and resubmit.");
            email(p.getUserId(), "Verification expired — InterviewAce",
                "your professional verification has expired. Upload your latest employment proof and resubmit to stay listed.");
            log.info("Verification expired for professional {}", p.getUserId());
        }
    }

    /* ─────────────── helpers ─────────────── */

    /** Single place where status + the legacy verified gate change together. */
    private void setStatus(ProfessionalProfile p, VerificationStatus status) {
        p.setVerificationStatus(status);
        p.setVerified(status == VerificationStatus.VERIFIED);
        profiles.save(p);
    }

    @Transactional(readOnly = true)
    public int estimatedReviewDays() {
        double avg = avgReviewDays();
        int fallback = settings.getInt(
            com.interviewace.settings.PlatformSettingsService.ESTIMATED_REVIEW_DAYS, fallbackReviewDays);
        return avg <= 0 ? fallback : Math.max(1, (int) Math.ceil(avg));
    }

    private double avgReviewDays() {
        List<VerificationRequest> decided = requests.findTop200ByDecidedAtIsNotNullOrderByDecidedAtDesc();
        if (decided.isEmpty()) return 0;
        double totalHours = decided.stream()
            .mapToDouble(r -> Duration.between(r.getSubmittedAt(), r.getDecidedAt()).toMinutes() / 60.0)
            .sum();
        return Math.round(totalHours / decided.size() / 24.0 * 10.0) / 10.0;
    }

    private long countProfiles(VerificationStatus st) {
        // Only count professionals who actually finished onboarding — the admin
        // directory list applies the same `onboardingCompleted = true` filter, so
        // without it the analytics strip reports phantom "in review" profiles that
        // never appear in any tab and can't be acted on.
        return ((Number) em.createQuery(
                "SELECT COUNT(p) FROM ProfessionalProfile p, User u "
                + "WHERE u.id = p.userId AND u.role = :role AND p.onboardingCompleted = true "
                + "AND p.verificationStatus = :st")
            .setParameter("role", Role.PROFESSIONAL)
            .setParameter("st", st)
            .getSingleResult()).longValue();
    }

    private List<EventDto> timeline(Long proId) {
        return events.findByProfessionalIdOrderByCreatedAtAsc(proId).stream()
            .map(e -> new EventDto(e.getEventType(), e.getDetail(), e.getActor(), e.getCreatedAt()))
            .toList();
    }

    private void event(Long proId, Long requestId, String type, String detail, String actor) {
        events.save(new VerificationEvent(proId, requestId, type,
            detail == null ? null : detail.substring(0, Math.min(detail.length(), 400)), actor));
    }

    private void notify(Long proId, String title, String body) {
        notifications.notify(proId, NotificationType.SYSTEM, title, body, "/dashboard/professional");
    }

    private void email(Long proId, String subject, String bodyAfterGreeting) {
        users.findById(proId).ifPresent(u ->
            mailer.send(u.getEmail(), subject, "Hi " + u.getName() + ", " + bodyAfterGreeting + "\n\n— InterviewAce"));
    }

    private ProfessionalProfile loadProfile(Long proId) {
        User u = users.findById(proId).orElseThrow(() -> ApiException.notFound("Professional"));
        if (u.getRole() != Role.PROFESSIONAL) throw ApiException.notFound("Professional");
        return profiles.findById(proId).orElseThrow(() -> ApiException.notFound("Professional profile"));
    }

    private DocumentDto toDto(VerificationDocument d, Boolean duplicate) {
        return new DocumentDto(d.getId(), d.getDocType().name(), d.getOriginalName(),
            d.getStatus().name(), d.getNote(), d.getUploadedAt(), duplicate);
    }

    private static String sha256(MultipartFile file) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(file.getBytes()));
        } catch (Exception e) {
            return null; // hash is best-effort; upload still proceeds
        }
    }

    private static String safe(String s) {
        return s == null || s.isBlank() ? "—" : s.trim();
    }
}
