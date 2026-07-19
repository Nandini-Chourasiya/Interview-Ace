package com.interviewace.session.service;

import com.interviewace.common.ApiException;
import com.interviewace.session.dto.ProfessionalCardDto;
import com.interviewace.session.dto.ProfessionalDetailDto;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class ProfessionalSearchService {

    private final UserRepository users;
    private final ProfessionalProfileRepository proProfiles;
    private final EntityManager em;
    private final com.interviewace.presence.PresenceService presence;

    public ProfessionalSearchService(UserRepository users,
                                     ProfessionalProfileRepository proProfiles,
                                     EntityManager em,
                                     com.interviewace.presence.PresenceService presence) {
        this.users = users;
        this.proProfiles = proProfiles;
        this.em = em;
        this.presence = presence;
    }

    public Page<ProfessionalCardDto> search(String domain,
                                            Double minRating,
                                            Long maxRatePaise,
                                            String query,
                                            Pageable pageable) {
        // Only active, COMPLETE, ADMIN-APPROVED profiles are listable: a
        // registered professional who never finished onboarding (no headline /
        // no rate) or hasn't been approved by an admin yet (verified = false)
        // must not appear to developers.
        StringBuilder where = new StringBuilder(
            " WHERE u.role = :role AND p.available = true AND p.verified = true "
            + " AND (u.pausedUntil IS NULL OR u.pausedUntil < CURRENT_TIMESTAMP) "
            + " AND p.headline IS NOT NULL AND p.headline <> '' "
            + " AND p.hourlyRatePaise > 0 ");
        Map<String, Object> params = new HashMap<>();
        params.put("role", Role.PROFESSIONAL);

        if (domain != null && !domain.isBlank()) {
            where.append(" AND lower(p.domain) = :domain ");
            params.put("domain", domain.toLowerCase());
        }
        if (minRating != null) {
            where.append(" AND p.ratingAvg >= :minRating ");
            params.put("minRating", java.math.BigDecimal.valueOf(minRating));
        }
        if (maxRatePaise != null) {
            where.append(" AND p.hourlyRatePaise <= :maxRate ");
            params.put("maxRate", maxRatePaise.intValue());
        }
        if (query != null && !query.isBlank()) {
            where.append(" AND (lower(u.name) LIKE :q OR lower(p.headline) LIKE :q OR lower(p.company) LIKE :q) ");
            params.put("q", "%" + query.toLowerCase() + "%");
        }

        String selectJpql = "SELECT u, p FROM User u JOIN ProfessionalProfile p ON p.userId = u.id "
            + where + " ORDER BY p.ratingAvg DESC, p.reviewCount DESC ";
        String countJpql = "SELECT COUNT(u) FROM User u JOIN ProfessionalProfile p ON p.userId = u.id " + where;

        TypedQuery<Object[]> q = em.createQuery(selectJpql, Object[].class);
        TypedQuery<Long> cq = em.createQuery(countJpql, Long.class);
        params.forEach((k, v) -> { q.setParameter(k, v); cq.setParameter(k, v); });

        q.setFirstResult((int) pageable.getOffset());
        q.setMaxResults(pageable.getPageSize());

        List<Object[]> rows = q.getResultList();
        long total = cq.getSingleResult();

        List<ProfessionalCardDto> content = rows.stream().map(r -> {
            User u = (User) r[0];
            ProfessionalProfile p = (ProfessionalProfile) r[1];
            return new ProfessionalCardDto(
                u.getId(), u.getName(), u.getAvatarUrl(),
                p.getHeadline(), p.getCompany(), p.getDomain(),
                p.getExperienceYears(), p.getHourlyRatePaise(),
                p.getRatingAvg(), p.getReviewCount(),
                p.isVerified(), p.isAvailable(),
                presence.isOnline(u.getId()),   // real-time presence, not a stored flag
                p.getSkills(),
                p.getResponseRatePct(), p.getAvgResponseMin()
            );
        }).toList();

        return new PageImpl<>(content, pageable, total);
    }

    public ProfessionalDetailDto detail(Long professionalId) {
        User u = users.findById(professionalId)
            .orElseThrow(() -> ApiException.notFound("Professional"));
        if (u.getRole() != Role.PROFESSIONAL) {
            throw ApiException.notFound("Professional");
        }
        ProfessionalProfile p = proProfiles.findById(professionalId)
            .orElseThrow(() -> ApiException.notFound("Professional profile"));
        // Not yet approved by an admin → invisible, same 404 as non-existent
        // so pending profiles can't be probed by iterating ids.
        if (!p.isVerified()) {
            throw ApiException.notFound("Professional");
        }

        return new ProfessionalDetailDto(
            u.getId(), u.getName(), u.getAvatarUrl(),
            p.getHeadline(), p.getBio(), p.getCompany(), p.getDomain(),
            p.getExperienceYears(), p.getHourlyRatePaise(),
            p.getRatingAvg(), p.getReviewCount(),
            p.getResponseRatePct(), p.getAvgResponseMin(),
            p.isVerified(), p.isAvailable(),
            p.getLinkedinUrl(), p.getGithubUrl(), p.getPortfolioUrl(),
            p.getSkills(), p.getLanguages(), p.getDomains()
        );
    }
}
