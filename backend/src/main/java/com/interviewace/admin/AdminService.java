package com.interviewace.admin;

import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class AdminService {

    private final UserRepository users;
    private final ProfessionalProfileRepository proProfiles;
    private final NotificationService notifications;
    private final com.interviewace.common.mail.Mailer mailer;
    private final EntityManager em;
    private final com.interviewace.verification.service.VerificationService verification;

    public AdminService(UserRepository users,
                        ProfessionalProfileRepository proProfiles,
                        NotificationService notifications,
                        com.interviewace.common.mail.Mailer mailer,
                        EntityManager em,
                        com.interviewace.verification.service.VerificationService verification) {
        this.users = users;
        this.proProfiles = proProfiles;
        this.notifications = notifications;
        this.mailer = mailer;
        this.em = em;
        this.verification = verification;
    }

    /**
     * Professional directory with verification-status filters and search.
     *  status: pending (PENDING + UNDER_REVIEW, default) | approved/verified |
     *          rejected | docs (additional documents) | suspended | expired | all
     *  q:      matches name, company, email, or LinkedIn URL
     */
    @Transactional(readOnly = true)
    public List<AdminProfessionalDto> listProfessionals(String status, String q) {
        String filter = switch (status == null ? "pending" : status.toLowerCase()) {
            case "approved", "verified" -> " AND p.verificationStatus = com.interviewace.verification.domain.VerificationStatus.VERIFIED ";
            case "rejected" -> " AND p.verificationStatus = com.interviewace.verification.domain.VerificationStatus.REJECTED ";
            case "docs" -> " AND p.verificationStatus = com.interviewace.verification.domain.VerificationStatus.ADDITIONAL_DOCUMENT_REQUIRED ";
            case "suspended" -> " AND p.verificationStatus = com.interviewace.verification.domain.VerificationStatus.SUSPENDED ";
            case "expired" -> " AND p.verificationStatus = com.interviewace.verification.domain.VerificationStatus.EXPIRED ";
            case "all" -> "";
            default -> " AND p.verificationStatus IN (com.interviewace.verification.domain.VerificationStatus.PENDING,"
                + " com.interviewace.verification.domain.VerificationStatus.UNDER_REVIEW) ";
        };
        String search = "";
        boolean hasQ = q != null && !q.isBlank();
        if (hasQ) {
            search = " AND (lower(u.name) LIKE :q OR lower(p.company) LIKE :q "
                + "OR lower(u.email) LIKE :q OR lower(p.linkedinUrl) LIKE :q) ";
        }
        var query = em.createQuery(
                "SELECT u, p FROM User u JOIN ProfessionalProfile p ON p.userId = u.id "
                // Stub profiles created at signup stay hidden until the wizard
                // is actually completed.
                + "WHERE u.role = :role AND p.onboardingCompleted = true " + filter + search
                + " ORDER BY u.createdAt DESC", Object[].class)
            .setParameter("role", Role.PROFESSIONAL);
        if (hasQ) query.setParameter("q", "%" + q.trim().toLowerCase() + "%");
        return query.getResultList().stream().map(r -> toDto((User) r[0], (ProfessionalProfile) r[1])).toList();
    }

    private AdminProfessionalDto toDto(User u, ProfessionalProfile p) {
        return new AdminProfessionalDto(
            u.getId(), u.getName(), u.getEmail(), u.getAvatarUrl(),
            p.getHeadline(), p.getCompany(), p.getDomain(),
            p.getExperienceYears(), p.getHourlyRatePaise(),
            p.getLinkedinUrl(), p.isVerified(), u.getCreatedAt(),
            p.getPreferredPayoutMethod(), p.getUpiId(), p.getBankAccountNumber(),
            p.getBankIfsc(), p.getAccountHolderName(), p.isPayoutVerified(),
            p.getVerificationStatus().name()
        );
    }

    /**
     * Approve — routed through the verification system so the request history,
     * timeline, expiry window and notifications all stay consistent whether the
     * admin uses this quick action or the full review screen.
     */
    public AdminProfessionalDto approve(Long professionalId) {
        verification.decide(professionalId, "APPROVE", null, null);
        return reload(professionalId);
    }

    /** Take a professional off the platform's listings (maps to SUSPENDED). */
    public AdminProfessionalDto revoke(Long professionalId) {
        verification.decide(professionalId, "SUSPEND", null, null);
        return reload(professionalId);
    }

    private AdminProfessionalDto reload(Long professionalId) {
        User u = users.findById(professionalId).orElseThrow(() -> ApiException.notFound("Professional"));
        ProfessionalProfile p = proProfiles.findById(professionalId)
            .orElseThrow(() -> ApiException.notFound("Professional profile"));
        return toDto(u, p);
    }

    /** Admin reviewed the professional's UPI/bank details and marked them safe to pay. */
    public AdminProfessionalDto verifyPayout(Long professionalId, boolean verified) {
        User u = users.findById(professionalId).orElseThrow(() -> ApiException.notFound("Professional"));
        if (u.getRole() != Role.PROFESSIONAL) throw ApiException.notFound("Professional");
        ProfessionalProfile p = proProfiles.findById(professionalId)
            .orElseThrow(() -> ApiException.notFound("Professional profile"));
        boolean hasDetails = (p.getUpiId() != null && !p.getUpiId().isBlank())
            || (p.getBankAccountNumber() != null && !p.getBankAccountNumber().isBlank());
        if (verified && !hasDetails) {
            throw ApiException.badRequest("No payout details on file to verify");
        }
        p.setPayoutVerified(verified);
        proProfiles.save(p);
        if (verified) {
            notifications.notify(professionalId, NotificationType.SYSTEM,
                "Payout details verified",
                "Your payout details were verified — settlements can now be paid out.",
                "/earnings");
        }
        return toDto(u, p);
    }
}
