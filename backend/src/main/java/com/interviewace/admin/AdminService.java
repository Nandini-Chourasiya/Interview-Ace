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
     * Real-time platform-health snapshot: user counts by role and session counts
     * by status. Read-only aggregation over existing tables — additive, touches
     * no write path. Revenue/settlement/refund/verification numbers come from the
     * finance and verification analytics endpoints the overview screen also calls.
     */
    @Transactional(readOnly = true)
    public AdminOverviewDto overview() {
        return new AdminOverviewDto(
            countUsers(null),
            countUsers(Role.DEVELOPER),
            countUsers(Role.PROFESSIONAL),
            countUsers(Role.ADMIN),
            countVerifiedProfessionals(),
            countSessions(null),
            countSessions(com.interviewace.ai.domain.SessionStatus.IN_PROGRESS),
            countSessions(com.interviewace.ai.domain.SessionStatus.SCHEDULED),
            countSessions(com.interviewace.ai.domain.SessionStatus.COMPLETED),
            countSessions(com.interviewace.ai.domain.SessionStatus.CANCELLED)
        );
    }

    private long countUsers(Role role) {
        String jpql = "SELECT COUNT(u) FROM User u" + (role == null ? "" : " WHERE u.role = :role");
        var q = em.createQuery(jpql, Long.class);
        if (role != null) q.setParameter("role", role);
        return q.getSingleResult();
    }

    private long countVerifiedProfessionals() {
        return em.createQuery(
                "SELECT COUNT(p) FROM ProfessionalProfile p WHERE p.verified = true", Long.class)
            .getSingleResult();
    }

    private long countSessions(com.interviewace.ai.domain.SessionStatus status) {
        String jpql = "SELECT COUNT(s) FROM MockSession s" + (status == null ? "" : " WHERE s.status = :st");
        var q = em.createQuery(jpql, Long.class);
        if (status != null) q.setParameter("st", status);
        return q.getSingleResult();
    }

    /* ─────────────── analytics & reports (charts) ─────────────── */

    /**
     * Business-analytics series for the reports screen. Monthly buckets are
     * computed in Java from raw timestamps so the queries stay portable across
     * H2 (dev) and PostgreSQL (prod) — no DB-specific date functions.
     */
    @Transactional(readOnly = true)
    public AdminReportsDtos.Reports reports() {
        return new AdminReportsDtos.Reports(
            userGrowthByMonth(), revenueByMonth(), topDomains(), sessionsByType(), sessionsByStatus());
    }

    private String monthKey(java.time.Instant t) {
        return java.time.YearMonth.from(t.atZone(java.time.ZoneOffset.UTC)).toString(); // yyyy-MM
    }

    private List<AdminReportsDtos.Point> lastTwelveMonths(java.util.Map<String, Long> byMonth) {
        var out = new java.util.ArrayList<AdminReportsDtos.Point>();
        java.time.YearMonth ym = java.time.YearMonth.now(java.time.ZoneOffset.UTC).minusMonths(11);
        for (int i = 0; i < 12; i++) {
            out.add(new AdminReportsDtos.Point(ym.toString(), byMonth.getOrDefault(ym.toString(), 0L)));
            ym = ym.plusMonths(1);
        }
        return out;
    }

    private List<AdminReportsDtos.Point> userGrowthByMonth() {
        List<java.time.Instant> dates = em.createQuery("SELECT u.createdAt FROM User u", java.time.Instant.class).getResultList();
        var counts = new java.util.HashMap<String, Long>();
        for (java.time.Instant t : dates) if (t != null) counts.merge(monthKey(t), 1L, Long::sum);
        return lastTwelveMonths(counts);
    }

    private List<AdminReportsDtos.Point> revenueByMonth() {
        List<Object[]> rows = em.createQuery(
                "SELECT p.createdAt, p.amountPaise FROM Payment p "
                + "WHERE p.status = com.interviewace.payment.domain.PaymentStatus.SUCCESS", Object[].class)
            .getResultList();
        var sums = new java.util.HashMap<String, Long>();
        for (Object[] r : rows) {
            java.time.Instant t = (java.time.Instant) r[0];
            Long amt = (Long) r[1];
            if (t != null && amt != null) sums.merge(monthKey(t), amt, Long::sum);
        }
        return lastTwelveMonths(sums);
    }

    private List<AdminReportsDtos.Point> topDomains() {
        List<Object[]> rows = em.createQuery(
                "SELECT s.domain, COUNT(s) FROM MockSession s WHERE s.domain IS NOT NULL "
                + "GROUP BY s.domain ORDER BY COUNT(s) DESC", Object[].class)
            .setMaxResults(8).getResultList();
        return rows.stream()
            .map(r -> new AdminReportsDtos.Point((String) r[0], ((Number) r[1]).longValue())).toList();
    }

    private List<AdminReportsDtos.Point> sessionsByType() {
        List<Object[]> rows = em.createQuery(
                "SELECT s.sessionType, COUNT(s) FROM MockSession s GROUP BY s.sessionType", Object[].class)
            .getResultList();
        return rows.stream().map(r -> new AdminReportsDtos.Point(
            r[0] == null ? "UNKNOWN" : ((Enum<?>) r[0]).name(), ((Number) r[1]).longValue())).toList();
    }

    private List<AdminReportsDtos.Point> sessionsByStatus() {
        List<Object[]> rows = em.createQuery(
                "SELECT s.status, COUNT(s) FROM MockSession s GROUP BY s.status", Object[].class)
            .getResultList();
        return rows.stream().map(r -> new AdminReportsDtos.Point(
            r[0] == null ? "UNKNOWN" : ((Enum<?>) r[0]).name(), ((Number) r[1]).longValue())).toList();
    }

    /* ─────────────── user management (developers + professionals) ─────────────── */

    /**
     * Admin user directory across all roles.
     *  role: DEVELOPER | PROFESSIONAL | ADMIN | all (default)
     *  q:    matches name or email
     */
    @Transactional(readOnly = true)
    public List<AdminUserDtos.UserRow> listUsers(String role, String q) {
        Role roleEnum = null;
        if (role != null && !role.isBlank() && !role.equalsIgnoreCase("all")) {
            try { roleEnum = Role.valueOf(role.trim().toUpperCase()); }
            catch (IllegalArgumentException ignored) { /* treat unknown as "all" */ }
        }
        boolean hasQ = q != null && !q.isBlank();
        var query = em.createQuery(
                "SELECT u FROM User u WHERE 1 = 1"
                + (roleEnum == null ? "" : " AND u.role = :role")
                + (hasQ ? " AND (lower(u.name) LIKE :q OR lower(u.email) LIKE :q)" : "")
                + " ORDER BY u.createdAt DESC", User.class)
            .setMaxResults(200);
        if (roleEnum != null) query.setParameter("role", roleEnum);
        if (hasQ) query.setParameter("q", "%" + q.trim().toLowerCase() + "%");
        return query.getResultList().stream().map(u -> new AdminUserDtos.UserRow(
            u.getId(), u.getName(), u.getEmail(), u.getRole().name(), u.getAvatarUrl(),
            u.isEmailVerified(), u.isSuspended(), u.getCreatedAt())).toList();
    }

    /** Full admin view of one user: account, role profile, and recent interview history. */
    @Transactional(readOnly = true)
    public AdminUserDtos.UserDetail userDetail(Long id) {
        User u = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        Integer xp = null, streak = null, totalSessions = null;
        String resumeUrl = null, domain = null;
        String company = null, headline = null, verificationStatus = null;
        Long hourlyRatePaise = null;
        Boolean verified = null, payoutVerified = null;
        if (u.getRole() == Role.DEVELOPER) {
            var dp = em.find(com.interviewace.user.domain.DeveloperProfile.class, id);
            if (dp != null) {
                xp = dp.getXp(); streak = dp.getStreakDays(); totalSessions = dp.getTotalSessions();
                domain = dp.getDomain();
                // Authenticated admin endpoint, never the stored public URL.
                boolean hasResume = (dp.getResumePath() != null && !dp.getResumePath().isBlank())
                                 || (dp.getResumeUrl() != null && !dp.getResumeUrl().isBlank());
                resumeUrl = hasResume ? "/api/admin/users/" + id + "/resume" : null;
            }
        } else if (u.getRole() == Role.PROFESSIONAL) {
            ProfessionalProfile pp = proProfiles.findById(id).orElse(null);
            if (pp != null) {
                company = pp.getCompany(); headline = pp.getHeadline();
                verificationStatus = pp.getVerificationStatus().name();
                hourlyRatePaise = pp.getHourlyRatePaise() == null ? null : pp.getHourlyRatePaise().longValue();
                verified = pp.isVerified(); payoutVerified = pp.isPayoutVerified();
            }
        }
        return new AdminUserDtos.UserDetail(
            u.getId(), u.getName(), u.getEmail(), u.getRole().name(), u.getAvatarUrl(),
            u.isEmailVerified(), u.isSuspended(), u.getPausedUntil(), u.getCreatedAt(),
            xp, streak, totalSessions, resumeUrl, domain,
            company, headline, verificationStatus, hourlyRatePaise, verified, payoutVerified,
            recentSessions(id));
    }

    private List<AdminUserDtos.SessionRow> recentSessions(Long userId) {
        List<com.interviewace.ai.domain.MockSession> list = em.createQuery(
                "SELECT s FROM MockSession s WHERE s.developer.id = :id OR s.professional.id = :id "
                + "ORDER BY s.createdAt DESC", com.interviewace.ai.domain.MockSession.class)
            .setParameter("id", userId).setMaxResults(20).getResultList();
        return list.stream().map(s -> {
            String counterpart = null;
            boolean userIsDev = s.getDeveloper() != null && s.getDeveloper().getId().equals(userId);
            if (userIsDev) {
                counterpart = s.getProfessional() == null ? null : s.getProfessional().getName();
            } else if (s.getProfessional() != null) {
                counterpart = s.getDeveloper() == null ? null : s.getDeveloper().getName();
            }
            return new AdminUserDtos.SessionRow(
                s.getId(),
                s.getSessionType() == null ? null : s.getSessionType().name(),
                s.getStatus() == null ? null : s.getStatus().name(),
                s.getDomain(), s.getDurationMin(), counterpart, s.getScheduledAt());
        }).toList();
    }

    /** Suspend or reactivate an account (admins can't be suspended). */
    public AdminUserDtos.UserRow setSuspended(Long id, boolean suspended) {
        User u = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        if (u.getRole() == Role.ADMIN) {
            throw ApiException.badRequest("Admin accounts cannot be suspended");
        }
        u.setSuspended(suspended);
        users.save(u);
        return new AdminUserDtos.UserRow(u.getId(), u.getName(), u.getEmail(), u.getRole().name(),
            u.getAvatarUrl(), u.isEmailVerified(), u.isSuspended(), u.getCreatedAt());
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
