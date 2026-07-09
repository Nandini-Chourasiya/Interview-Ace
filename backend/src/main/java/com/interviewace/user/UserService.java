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

    public UserService(UserRepository users,
                       DeveloperProfileRepository devProfiles,
                       ProfessionalProfileRepository proProfiles) {
        this.users = users;
        this.devProfiles = devProfiles;
        this.proProfiles = proProfiles;
    }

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
                    p.getDomain(), p.getResumeUrl(),
                    p.getLinkedinUrl(), p.getGithubUrl(), p.getPortfolioUrl(),
                    p.getXp(), p.getLevel(), p.getStreakDays(), p.getTotalSessions(),
                    p.getSkills(), p.getLanguages()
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
                    p.getSkills(), p.getLanguages()
                );
            }
        }
        return new MeResponse(u.getId(), u.getEmail(), u.getName(), u.getRole(), u.getAvatarUrl(), dev, pro);
    }

    public MeResponse updateProfile(Long userId, UpdateProfileRequest req) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (req.name() != null && !req.name().isBlank()) u.setName(req.name().trim());

        if (u.getRole() == Role.DEVELOPER) {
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
            devProfiles.save(p);
        } else if (u.getRole() == Role.PROFESSIONAL) {
            ProfessionalProfile p = proProfiles.findById(userId).orElseGet(() -> {
                ProfessionalProfile fresh = new ProfessionalProfile();
                fresh.setUserId(userId);
                return fresh;
            });
            if (req.headline() != null) p.setHeadline(req.headline());
            if (req.bio() != null) p.setBio(req.bio());
            if (req.company() != null) p.setCompany(req.company());
            if (req.domain() != null) p.setDomain(req.domain());
            if (req.experienceYears() != null) p.setExperienceYears(req.experienceYears());
            if (req.hourlyRatePaise() != null) p.setHourlyRatePaise(req.hourlyRatePaise());
            if (req.available() != null) p.setAvailable(req.available());
            if (req.linkedinUrl() != null) p.setLinkedinUrl(req.linkedinUrl().trim());
            if (req.githubUrl() != null) p.setGithubUrl(req.githubUrl().trim());
            if (req.portfolioUrl() != null) p.setPortfolioUrl(req.portfolioUrl().trim());
            if (req.razorpayAccountId() != null) p.setRazorpayAccountId(req.razorpayAccountId().trim());
            if (req.skills() != null) p.setSkills(new HashSet<>(req.skills()));
            if (req.languages() != null) p.setLanguages(new HashSet<>(req.languages()));
            proProfiles.save(p);
        }
        users.save(u);
        return me(userId);
    }

    public String updateAvatarUrl(Long userId, String url) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        u.setAvatarUrl(url);
        users.save(u);
        return url;
    }

    public String updateResumeUrl(Long userId, String url) {
        DeveloperProfile p = devProfiles.findById(userId)
            .orElseThrow(() -> ApiException.badRequest("Only developers have a resume"));
        p.setResumeUrl(url);
        devProfiles.save(p);
        return url;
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
