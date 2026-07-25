package com.interviewace.user;

import com.interviewace.common.ApiException;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import com.interviewace.user.dto.MeResponse;
import com.interviewace.user.dto.UpdateProfileRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Set;

@Service
@Transactional
public class UserService {

    private final UserRepository users;
    private final DeveloperProfileRepository devProfiles;
    private final ProfessionalProfileRepository proProfiles;
    private final com.interviewace.verification.service.VerificationService verification;

    public UserService(UserRepository users,
                       DeveloperProfileRepository devProfiles,
                       ProfessionalProfileRepository proProfiles,
                       com.interviewace.verification.service.VerificationService verification,
                       com.interviewace.files.FileStorageService files) {
        this.users = users;
        this.devProfiles = devProfiles;
        this.proProfiles = proProfiles;
        this.verification = verification;
        this.files = files;
    }

    private final com.interviewace.files.FileStorageService files;

    @Transactional(readOnly = true)
    public MeResponse me(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        MeResponse.DeveloperBlock dev = null;
        MeResponse.ProfessionalBlock pro = null;
        if (u.getRole() == Role.DEVELOPER) {
            DeveloperProfile p = devProfiles.findById(userId).orElse(null);
            if (p != null) {
                dev = new MeResponse.DeveloperBlock(
                    p.getHeadline(), p.getBio(), p.getTargetRole(), p.getCurrentLevel(),
                    // Authenticated endpoint, not a public object URL. Null when
                    // there is no résumé, so the client can still test presence.
                    p.getDomain(), resumeEndpointOrNull(p),
                    p.getLinkedinUrl(), p.getGithubUrl(), p.getPortfolioUrl(),
                    p.getXp(), p.getLevel(), p.getStreakDays(), p.getTotalSessions(),
                    p.getSkills(), p.getLanguages(),
                    p.getDateOfBirth(), p.getPhone(), p.getGraduationYear(), p.getCgpa()
                );
            }
        } else if (u.getRole() == Role.PROFESSIONAL) {
            ProfessionalProfile p = proProfiles.findById(userId).orElse(null);
            if (p != null) {
                pro = new MeResponse.ProfessionalBlock(
                    p.getHeadline(), p.getBio(), p.getCompany(), p.getDomain(),
                    p.getExperienceYears(), p.getHourlyRatePaise(),
                    p.getRatingAvg(), p.getReviewCount(),
                    p.getResponseRatePct(), p.getAvgResponseMin(),
                    p.isVerified(), p.isAvailable(),
                    p.getLinkedinUrl(), p.getGithubUrl(), p.getPortfolioUrl(),
                    p.getRazorpayAccountId(),
                    p.getSkills(), p.getLanguages(),
                    p.getUpiId(), p.getBankAccountNumber(), p.getBankIfsc(),
                    p.getAccountHolderName(), p.getPreferredPayoutMethod(), p.isPayoutVerified()
                );
            }
        }
        return new MeResponse(u.getId(), u.getEmail(), u.getName(), u.getRole(), u.getAvatarUrl(), dev, pro);
    }

    /**
     * Role-agnostic public profile for viewing OTHER users (e.g. a professional
     * opening the developer who requested a session). Personal fields (phone,
     * DOB, payout details, resume) are deliberately excluded.
     */
    @Transactional(readOnly = true)
    public com.interviewace.user.dto.PublicProfileDto publicProfile(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (u.getRole() == Role.DEVELOPER) {
            DeveloperProfile p = devProfiles.findById(userId).orElse(null);
            return new com.interviewace.user.dto.PublicProfileDto(
                u.getId(), u.getName(), u.getAvatarUrl(), "DEVELOPER",
                p == null ? null : p.getHeadline(),
                p == null ? null : p.getBio(),
                p == null ? null : p.getDomain(),
                p == null ? Set.of() : p.getSkills(),
                p == null ? Set.of() : p.getLanguages(),
                p == null ? null : p.getLinkedinUrl(),
                p == null ? null : p.getGithubUrl(),
                p == null ? null : p.getPortfolioUrl(),
                p == null ? null : p.getLevel(),
                p == null ? null : p.getXp(),
                p == null ? null : p.getStreakDays(),
                p == null ? null : p.getTotalSessions(),
                p == null ? null : p.getCurrentLevel(),
                null, null, null, null, null, null
            );
        }
        if (u.getRole() == Role.PROFESSIONAL) {
            ProfessionalProfile p = proProfiles.findById(userId).orElse(null);
            return new com.interviewace.user.dto.PublicProfileDto(
                u.getId(), u.getName(), u.getAvatarUrl(), "PROFESSIONAL",
                p == null ? null : p.getHeadline(),
                p == null ? null : p.getBio(),
                p == null ? null : p.getDomain(),
                p == null ? Set.of() : p.getSkills(),
                p == null ? Set.of() : p.getLanguages(),
                p == null ? null : p.getLinkedinUrl(),
                p == null ? null : p.getGithubUrl(),
                p == null ? null : p.getPortfolioUrl(),
                null, null, null, null, null,
                p == null ? null : p.getCompany(),
                p == null ? null : p.getExperienceYears(),
                p == null ? null : p.getHourlyRatePaise(),
                p == null ? null : p.getRatingAvg(),
                p == null ? null : p.getReviewCount(),
                p == null ? null : p.isVerified()
            );
        }
        // Admin accounts have no public profile.
        throw ApiException.notFound("User");
    }

    public MeResponse updateProfile(Long userId, UpdateProfileRequest req) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (req.name() != null && !req.name().isBlank()) u.setName(req.name().trim());

        if (u.getRole() == Role.DEVELOPER) {
            // Backend is the source of truth: enforce the same rules the
            // onboarding UI applies (age 16–80, graduation year ≤ current+8,
            // CGPA 0–10 or percentage 0–100, phone exactly 10 digits).
            validateDeveloperPersonalFields(req);
            DeveloperProfile p = devProfiles.findById(userId).orElseGet(() -> {
                DeveloperProfile fresh = new DeveloperProfile();
                fresh.setUserId(userId);
                return fresh;
            });
            if (req.headline() != null) p.setHeadline(req.headline());
            if (req.bio() != null) p.setBio(req.bio());
            if (req.targetRole() != null) p.setTargetRole(req.targetRole());
            if (req.currentLevel() != null) p.setCurrentLevel(req.currentLevel());
            if (req.domain() != null) p.setDomain(req.domain());
            if (req.linkedinUrl() != null) p.setLinkedinUrl(req.linkedinUrl().trim());
            if (req.githubUrl() != null) p.setGithubUrl(req.githubUrl().trim());
            if (req.portfolioUrl() != null) p.setPortfolioUrl(req.portfolioUrl().trim());
            if (req.skills() != null) p.setSkills(new HashSet<>(req.skills()));
            if (req.languages() != null) p.setLanguages(new HashSet<>(req.languages()));
            if (req.dateOfBirth() != null) p.setDateOfBirth(req.dateOfBirth());
            if (req.phone() != null) p.setPhone(req.phone().isBlank() ? null : req.phone().trim());
            if (req.graduationYear() != null) p.setGraduationYear(req.graduationYear());
            if (req.cgpa() != null) p.setCgpa(req.cgpa().isBlank() ? null : req.cgpa().trim());
            devProfiles.save(p);
        } else if (u.getRole() == Role.PROFESSIONAL) {
            ProfessionalProfile p = proProfiles.findById(userId).orElseGet(() -> {
                ProfessionalProfile fresh = new ProfessionalProfile();
                fresh.setUserId(userId);
                return fresh;
            });
            if (req.headline() != null) p.setHeadline(req.headline());
            if (req.bio() != null) p.setBio(req.bio());
            // A verified professional changing employers must not silently stay
            // verified — the verification system pulls them back to review.
            String oldCompany = p.getCompany();
            boolean companyChanged = req.company() != null && !req.company().isBlank()
                && !req.company().trim().equalsIgnoreCase(oldCompany == null ? "" : oldCompany.trim());
            if (req.company() != null) p.setCompany(req.company());
            if (companyChanged) verification.onCompanyChanged(userId, oldCompany, req.company().trim());
            if (req.domain() != null) p.setDomain(req.domain());
            if (req.experienceYears() != null) p.setExperienceYears(req.experienceYears());
            if (req.hourlyRatePaise() != null) p.setHourlyRatePaise(req.hourlyRatePaise());
            if (req.available() != null) p.setAvailable(req.available());
            // One-way latch: once onboarding is done the profile stays visible
            // to admins — later partial edits can't hide it again.
            if (Boolean.TRUE.equals(req.onboardingCompleted())) p.setOnboardingCompleted(true);
            if (req.linkedinUrl() != null) p.setLinkedinUrl(req.linkedinUrl().trim());
            if (req.githubUrl() != null) p.setGithubUrl(req.githubUrl().trim());
            if (req.portfolioUrl() != null) p.setPortfolioUrl(req.portfolioUrl().trim());
            if (req.razorpayAccountId() != null) p.setRazorpayAccountId(req.razorpayAccountId().trim());
            // Payout destination: any change invalidates the admin's verification
            // so money is never sent to unreviewed details.
            boolean payoutChanged = false;
            if (req.upiId() != null) {
                payoutChanged |= !req.upiId().trim().equals(nz(p.getUpiId()));
                p.setUpiId(blankToNull(req.upiId()));
            }
            if (req.bankAccountNumber() != null) {
                payoutChanged |= !req.bankAccountNumber().trim().equals(nz(p.getBankAccountNumber()));
                p.setBankAccountNumber(blankToNull(req.bankAccountNumber()));
            }
            if (req.bankIfsc() != null) {
                payoutChanged |= !req.bankIfsc().trim().toUpperCase().equals(nz(p.getBankIfsc()));
                p.setBankIfsc(req.bankIfsc().isBlank() ? null : req.bankIfsc().trim().toUpperCase());
            }
            if (req.accountHolderName() != null) {
                payoutChanged |= !req.accountHolderName().trim().equals(nz(p.getAccountHolderName()));
                p.setAccountHolderName(blankToNull(req.accountHolderName()));
            }
            if (req.preferredPayoutMethod() != null && !req.preferredPayoutMethod().isBlank()) {
                p.setPreferredPayoutMethod(req.preferredPayoutMethod().trim().toUpperCase());
            }
            if (payoutChanged) p.setPayoutVerified(false);
            if (req.skills() != null) p.setSkills(new HashSet<>(req.skills()));
            if (req.languages() != null) p.setLanguages(new HashSet<>(req.languages()));
            if (req.domains() != null) p.setDomains(new HashSet<>(req.domains()));
            proProfiles.save(p);
        }
        users.save(u);
        // Custom skills/domains stay on the user's own profile only — they are
        // deliberately NOT appended to the shared suggestion catalogs.
        return me(userId);
    }

    /**
     * Mirrors the developer onboarding UI rules so the backend stays the source
     * of truth even if the frontend checks are bypassed. Bean-validation on the
     * DTO covers the static bounds (not-future DOB, 10-digit phone, year ≥ 1950);
     * the dynamic/range rules that annotations can't express live here.
     */
    private void validateDeveloperPersonalFields(UpdateProfileRequest req) {
        if (req.dateOfBirth() != null) {
            java.time.LocalDate dob = req.dateOfBirth();
            java.time.LocalDate today = java.time.LocalDate.now();
            if (dob.isAfter(today)) throw ApiException.badRequest("Date of birth can't be in the future");
            int age = java.time.Period.between(dob, today).getYears();
            if (age < 16) throw ApiException.badRequest("You must be at least 16 years old");
            if (age > 80) throw ApiException.badRequest("Age can't be more than 80 years");
        }
        if (req.graduationYear() != null) {
            int max = java.time.Year.now().getValue() + 8;
            if (req.graduationYear() < 1950 || req.graduationYear() > max) {
                throw ApiException.badRequest("Graduation year must be between 1950 and " + max);
            }
        }
        if (req.phone() != null && !req.phone().isBlank() && !req.phone().trim().matches("\\d{10}")) {
            throw ApiException.badRequest("Mobile number must be exactly 10 digits");
        }
        if (req.cgpa() != null && !req.cgpa().isBlank()) {
            String raw = req.cgpa().trim();
            boolean percent = raw.endsWith("%");
            String num = percent ? raw.substring(0, raw.length() - 1).trim() : raw;
            if (!num.matches("\\d+(\\.\\d+)?")) {
                throw ApiException.badRequest("Enter a valid CGPA (0–10) or percentage (0–100)");
            }
            double val = Double.parseDouble(num);
            if (val < 0) throw ApiException.badRequest("CGPA / percentage can't be negative");
            if (percent || val > 10) {
                if (val > 100) throw ApiException.badRequest("Percentage can't be more than 100");
            }
        }
    }

    private static String nz(String s) { return s == null ? "" : s; }
    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    public String updateAvatarUrl(Long userId, String url) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        u.setAvatarUrl(url);
        users.save(u);
        return url;
    }

    /**
     * Records the private storage locator for a newly uploaded résumé. The
     * legacy {@code resumeUrl} column is intentionally left as-is so that
     * rolling the code back restores the previous behaviour with no data loss.
     */
    public String updateResumePath(Long userId, String storedPath) {
        DeveloperProfile p = devProfiles.findById(userId)
            .orElseThrow(() -> ApiException.badRequest("Only developers have a resume"));
        p.setResumePath(storedPath);
        devProfiles.save(p);
        return storedPath;
    }

    /**
     * Private storage locator for a user's résumé, resolving rows written before
     * private storage existed. Throws if the user has no résumé, so callers can
     * stream the result directly.
     */
    @Transactional(readOnly = true)
    public String resumeStoredPath(Long userId) {
        DeveloperProfile p = devProfiles.findById(userId)
            .orElseThrow(() -> ApiException.notFound("Resume"));
        if (p.getResumePath() != null && !p.getResumePath().isBlank()) {
            return p.getResumePath();
        }
        String legacy = files.resolveLegacyResumePath(p.getResumeUrl());
        if (legacy == null) throw ApiException.notFound("Resume");
        return legacy;
    }

    /** The owner's résumé endpoint, or null when no résumé exists. */
    private static String resumeEndpointOrNull(DeveloperProfile p) {
        boolean present = (p.getResumePath() != null && !p.getResumePath().isBlank())
                       || (p.getResumeUrl() != null && !p.getResumeUrl().isBlank());
        return present ? "/api/me/resume" : null;
    }

    /** True when the user has a résumé, by either the new or the legacy column. */
    @Transactional(readOnly = true)
    public boolean hasResume(Long userId) {
        return devProfiles.findById(userId)
            .map(p -> (p.getResumePath() != null && !p.getResumePath().isBlank())
                   || (p.getResumeUrl() != null && !p.getResumeUrl().isBlank()))
            .orElse(false);
    }

    public void removeAvatar(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        u.setAvatarUrl(null);
        users.save(u);
    }

    /** Hide the profile from search/matching for the given number of days. */
    public void pause(Long userId, int days) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        u.setPausedUntil(java.time.Instant.now().plus(java.time.Duration.ofDays(days)));
        users.save(u);
    }
}
