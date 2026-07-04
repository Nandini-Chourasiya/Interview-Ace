package com.interviewace.user.domain;

import com.interviewace.common.BaseEntity;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "professional_profile")
public class ProfessionalProfile extends BaseEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    // Guards concurrent rating-aggregate updates against lost writes.
    @Version
    @Column(nullable = false)
    private long version;

    @Column(length = 160)
    private String headline;

    @Column(length = 2000)
    private String bio;

    @Column(length = 120)
    private String company;

    @Column(length = 40)
    private String domain;

    @Column(name = "experience_years", nullable = false)
    private Integer experienceYears = 0;

    @Column(name = "hourly_rate_paise", nullable = false)
    private Integer hourlyRatePaise = 0;

    @Column(name = "rating_avg", precision = 3, scale = 2, nullable = false)
    private BigDecimal ratingAvg = BigDecimal.ZERO;

    @Column(name = "review_count", nullable = false)
    private Integer reviewCount = 0;

    @Column(name = "response_rate_pct", nullable = false)
    private Integer responseRatePct = 0;

    @Column(name = "avg_response_min", nullable = false)
    private Integer avgResponseMin = 0;

    @Column(nullable = false)
    private boolean verified = false;

    @Column(nullable = false)
    private boolean available = true;

    @Column(name = "razorpay_account_id", length = 100)
    private String razorpayAccountId;

    @Column(name = "linkedin_url", length = 300)
    private String linkedinUrl;

    @Column(name = "github_url", length = 300)
    private String githubUrl;

    @Column(name = "portfolio_url", length = 300)
    private String portfolioUrl;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "professional_skill", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "skill", length = 80)
    private Set<String> skills = new HashSet<>();

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "professional_language", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "language", length = 40)
    private Set<String> languages = new HashSet<>();

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getHeadline() { return headline; }
    public void setHeadline(String headline) { this.headline = headline; }
    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = company; }
    public String getDomain() { return domain; }
    public void setDomain(String domain) { this.domain = domain; }
    public Integer getExperienceYears() { return experienceYears; }
    public void setExperienceYears(Integer experienceYears) { this.experienceYears = experienceYears; }
    public Integer getHourlyRatePaise() { return hourlyRatePaise; }
    public void setHourlyRatePaise(Integer hourlyRatePaise) { this.hourlyRatePaise = hourlyRatePaise; }
    public BigDecimal getRatingAvg() { return ratingAvg; }
    public void setRatingAvg(BigDecimal ratingAvg) { this.ratingAvg = ratingAvg; }
    public Integer getReviewCount() { return reviewCount; }
    public void setReviewCount(Integer reviewCount) { this.reviewCount = reviewCount; }
    public Integer getResponseRatePct() { return responseRatePct; }
    public void setResponseRatePct(Integer responseRatePct) { this.responseRatePct = responseRatePct; }
    public Integer getAvgResponseMin() { return avgResponseMin; }
    public void setAvgResponseMin(Integer avgResponseMin) { this.avgResponseMin = avgResponseMin; }
    public boolean isVerified() { return verified; }
    public void setVerified(boolean verified) { this.verified = verified; }
    public boolean isAvailable() { return available; }
    public void setAvailable(boolean available) { this.available = available; }
    public String getRazorpayAccountId() { return razorpayAccountId; }
    public void setRazorpayAccountId(String razorpayAccountId) { this.razorpayAccountId = razorpayAccountId; }
    public String getLinkedinUrl() { return linkedinUrl; }
    public void setLinkedinUrl(String linkedinUrl) { this.linkedinUrl = linkedinUrl; }
    public String getGithubUrl() { return githubUrl; }
    public void setGithubUrl(String githubUrl) { this.githubUrl = githubUrl; }
    public String getPortfolioUrl() { return portfolioUrl; }
    public void setPortfolioUrl(String portfolioUrl) { this.portfolioUrl = portfolioUrl; }
    public Set<String> getSkills() { return skills; }
    public void setSkills(Set<String> skills) { this.skills = skills; }
    public Set<String> getLanguages() { return languages; }
    public void setLanguages(Set<String> languages) { this.languages = languages; }
}
