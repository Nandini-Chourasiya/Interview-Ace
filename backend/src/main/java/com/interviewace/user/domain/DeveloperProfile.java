package com.interviewace.user.domain;

import com.interviewace.common.BaseEntity;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "developer_profile")
public class DeveloperProfile extends BaseEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    // Guards concurrent XP/streak updates against lost writes.
    @Version
    @Column(nullable = false)
    private long version;

    @Column(length = 160)
    private String headline;

    @Column(length = 2000)
    private String bio;

    @Column(name = "target_role", length = 160)
    private String targetRole;

    @Column(name = "current_level", length = 40)
    private String currentLevel;

    @Column(length = 40)
    private String domain;

    // ── Onboarding personal fields (persisted; validated in UserService) ──
    @Column(name = "date_of_birth")
    private java.time.LocalDate dateOfBirth;

    @Column(length = 10)
    private String phone;

    @Column(name = "graduation_year")
    private Integer graduationYear;

    @Column(length = 10)
    private String cgpa;

    /** Legacy public résumé URL. Superseded by {@link #resumePath}; kept for rollback. */
    @Column(name = "resume_url", length = 500)
    private String resumeUrl;

    /** Locator in PRIVATE storage ("sb:resumes/…" or "resumes/…"). Never a public URL. */
    @Column(name = "resume_path", length = 500)
    private String resumePath;

    @Column(name = "linkedin_url", length = 300)
    private String linkedinUrl;

    @Column(name = "github_url", length = 300)
    private String githubUrl;

    @Column(name = "portfolio_url", length = 300)
    private String portfolioUrl;

    @Column(nullable = false)
    private Integer xp = 0;

    @Column(name = "user_level", nullable = false)
    private Integer level = 1;

    @Column(name = "streak_days", nullable = false)
    private Integer streakDays = 0;

    @Column(name = "last_session_at")
    private Instant lastSessionAt;

    @Column(name = "total_sessions", nullable = false)
    private Integer totalSessions = 0;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "developer_skill", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "skill", length = 80)
    private Set<String> skills = new HashSet<>();

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "developer_language", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "language", length = 40)
    private Set<String> languages = new HashSet<>();

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getHeadline() { return headline; }
    public void setHeadline(String headline) { this.headline = headline; }
    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }
    public String getTargetRole() { return targetRole; }
    public void setTargetRole(String targetRole) { this.targetRole = targetRole; }
    public String getCurrentLevel() { return currentLevel; }
    public void setCurrentLevel(String currentLevel) { this.currentLevel = currentLevel; }
    public String getDomain() { return domain; }
    public void setDomain(String domain) { this.domain = domain; }
    public java.time.LocalDate getDateOfBirth() { return dateOfBirth; }
    public void setDateOfBirth(java.time.LocalDate dateOfBirth) { this.dateOfBirth = dateOfBirth; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public Integer getGraduationYear() { return graduationYear; }
    public void setGraduationYear(Integer graduationYear) { this.graduationYear = graduationYear; }
    public String getCgpa() { return cgpa; }
    public void setCgpa(String cgpa) { this.cgpa = cgpa; }
    public String getResumeUrl() { return resumeUrl; }
    public void setResumeUrl(String resumeUrl) { this.resumeUrl = resumeUrl; }
    public String getResumePath() { return resumePath; }
    public void setResumePath(String resumePath) { this.resumePath = resumePath; }
    public String getLinkedinUrl() { return linkedinUrl; }
    public void setLinkedinUrl(String linkedinUrl) { this.linkedinUrl = linkedinUrl; }
    public String getGithubUrl() { return githubUrl; }
    public void setGithubUrl(String githubUrl) { this.githubUrl = githubUrl; }
    public String getPortfolioUrl() { return portfolioUrl; }
    public void setPortfolioUrl(String portfolioUrl) { this.portfolioUrl = portfolioUrl; }
    public Integer getXp() { return xp; }
    public void setXp(Integer xp) { this.xp = xp; }
    public Integer getLevel() { return level; }
    public void setLevel(Integer level) { this.level = level; }
    public Integer getStreakDays() { return streakDays; }
    public void setStreakDays(Integer streakDays) { this.streakDays = streakDays; }
    public Instant getLastSessionAt() { return lastSessionAt; }
    public void setLastSessionAt(Instant lastSessionAt) { this.lastSessionAt = lastSessionAt; }
    public Integer getTotalSessions() { return totalSessions; }
    public void setTotalSessions(Integer totalSessions) { this.totalSessions = totalSessions; }
    public Set<String> getSkills() { return skills; }
    public void setSkills(Set<String> skills) { this.skills = skills; }
    public Set<String> getLanguages() { return languages; }
    public void setLanguages(Set<String> languages) { this.languages = languages; }
}
