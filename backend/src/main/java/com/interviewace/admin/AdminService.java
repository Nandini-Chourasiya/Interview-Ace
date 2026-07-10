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

    public AdminService(UserRepository users,
                        ProfessionalProfileRepository proProfiles,
                        NotificationService notifications,
                        com.interviewace.common.mail.Mailer mailer,
                        EntityManager em) {
        this.users = users;
        this.proProfiles = proProfiles;
        this.notifications = notifications;
        this.mailer = mailer;
        this.em = em;
    }

    /** status: "pending" (default) | "approved" | "all" */
    @Transactional(readOnly = true)
    public List<AdminProfessionalDto> listProfessionals(String status) {
        String filter = switch (status == null ? "pending" : status.toLowerCase()) {
            case "approved" -> " AND p.verified = true ";
            case "all" -> "";
            default -> " AND p.verified = false ";
        };
        var rows = em.createQuery(
                "SELECT u, p FROM User u JOIN ProfessionalProfile p ON p.userId = u.id "
                + "WHERE u.role = :role " + filter + " ORDER BY u.createdAt DESC", Object[].class)
            .setParameter("role", Role.PROFESSIONAL)
            .getResultList();
        return rows.stream().map(r -> {
            User u = (User) r[0];
            ProfessionalProfile p = (ProfessionalProfile) r[1];
            return new AdminProfessionalDto(
                u.getId(), u.getName(), u.getEmail(), u.getAvatarUrl(),
                p.getHeadline(), p.getCompany(), p.getDomain(),
                p.getExperienceYears(), p.getHourlyRatePaise(),
                p.getLinkedinUrl(), p.isVerified(), u.getCreatedAt()
            );
        }).toList();
    }

    public AdminProfessionalDto approve(Long professionalId) {
        var result = setVerified(professionalId, true);
        notifications.notify(professionalId, NotificationType.SYSTEM,
            "Your profile is approved 🎉",
            "You're now visible to developers and can accept session requests.",
            "/dashboard/professional");
        users.findById(professionalId).ifPresent(u -> mailer.send(u.getEmail(),
            "InterviewAce — your professional profile is approved",
            "Hi " + u.getName() + ". An admin approved your profile. You're now listed "
            + "to developers, and incoming session requests can be accepted from your dashboard."));
        return result;
    }

    /** Take a previously approved (or pending) professional off the platform's listings. */
    public AdminProfessionalDto revoke(Long professionalId) {
        return setVerified(professionalId, false);
    }

    private AdminProfessionalDto setVerified(Long professionalId, boolean verified) {
        User u = users.findById(professionalId).orElseThrow(() -> ApiException.notFound("Professional"));
        if (u.getRole() != Role.PROFESSIONAL) throw ApiException.notFound("Professional");
        ProfessionalProfile p = proProfiles.findById(professionalId)
            .orElseThrow(() -> ApiException.notFound("Professional profile"));
        p.setVerified(verified);
        proProfiles.save(p);
        return new AdminProfessionalDto(
            u.getId(), u.getName(), u.getEmail(), u.getAvatarUrl(),
            p.getHeadline(), p.getCompany(), p.getDomain(),
            p.getExperienceYears(), p.getHourlyRatePaise(),
            p.getLinkedinUrl(), p.isVerified(), u.getCreatedAt()
        );
    }
}
