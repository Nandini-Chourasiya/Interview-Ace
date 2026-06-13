package com.interviewace.search;

import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Cross-entity search. Uses simple LIKE queries against indexed text columns
 * — fine for the current scale. Swap for Postgres FTS / Elasticsearch later.
 */
@Service
@Transactional(readOnly = true)
public class SearchService {

    private static final int PER_BUCKET = 5;

    private final EntityManager em;

    public SearchService(EntityManager em) {
        this.em = em;
    }

    public SearchResultDto search(String rawQuery) {
        String q = rawQuery == null ? "" : rawQuery.trim();
        if (q.isBlank()) {
            return new SearchResultDto(q, 0, List.of(), List.of(), List.of());
        }
        String pattern = "%" + q.toLowerCase() + "%";

        var pros = searchProfessionals(pattern);
        var posts = searchPosts(pattern);
        var topics = searchTopics(pattern);

        return new SearchResultDto(q,
            pros.size() + posts.size() + topics.size(),
            pros, posts, topics);
    }

    private List<SearchResultDto.Hit> searchProfessionals(String pattern) {
        String jpql = """
            SELECT u.id, u.name, u.avatarUrl, p.headline
            FROM User u JOIN ProfessionalProfile p ON p.userId = u.id
            WHERE u.role = com.interviewace.user.domain.Role.PROFESSIONAL
              AND p.available = true
              AND (lower(u.name) LIKE :q
                   OR lower(p.headline) LIKE :q
                   OR lower(p.company) LIKE :q
                   OR lower(p.domain) LIKE :q)
            ORDER BY p.ratingAvg DESC, p.reviewCount DESC
            """;
        TypedQuery<Object[]> q = em.createQuery(jpql, Object[].class);
        q.setParameter("q", pattern);
        q.setMaxResults(PER_BUCKET);
        List<SearchResultDto.Hit> hits = new ArrayList<>();
        for (Object[] row : q.getResultList()) {
            Long id = (Long) row[0];
            String name = (String) row[1];
            String avatar = (String) row[2];
            String headline = (String) row[3];
            hits.add(new SearchResultDto.Hit("professional", id, name, headline, avatar, "/profile/" + id));
        }
        return hits;
    }

    private List<SearchResultDto.Hit> searchPosts(String pattern) {
        String jpql = """
            SELECT p.id, p.title, p.body
            FROM Post p
            WHERE lower(p.title) LIKE :q OR lower(p.body) LIKE :q
            ORDER BY p.createdAt DESC
            """;
        try {
            TypedQuery<Object[]> q = em.createQuery(jpql, Object[].class);
            q.setParameter("q", pattern);
            q.setMaxResults(PER_BUCKET);
            List<SearchResultDto.Hit> hits = new ArrayList<>();
            for (Object[] row : q.getResultList()) {
                Long id = (Long) row[0];
                String title = (String) row[1];
                String body = (String) row[2];
                String excerpt = body == null ? "" : (body.length() > 140 ? body.substring(0, 140) + "…" : body);
                hits.add(new SearchResultDto.Hit("post", id, title, excerpt, null, "/community/" + id));
            }
            return hits;
        } catch (Exception e) {
            // Community Post entity may not exist yet — degrade gracefully
            return List.of();
        }
    }

    private List<SearchResultDto.Hit> searchTopics(String pattern) {
        String jpql = """
            SELECT t.id, t.title, t.category
            FROM com.interviewace.gd.domain.GdTopic t
            WHERE t.active = true AND lower(t.title) LIKE :q
            ORDER BY t.id DESC
            """;
        TypedQuery<Object[]> q = em.createQuery(jpql, Object[].class);
        q.setParameter("q", pattern);
        q.setMaxResults(PER_BUCKET);
        List<SearchResultDto.Hit> hits = new ArrayList<>();
        for (Object[] row : q.getResultList()) {
            Long id = (Long) row[0];
            String title = (String) row[1];
            String category = (String) row[2];
            hits.add(new SearchResultDto.Hit("topic", id, title, category, null, "/gd/rooms?topic=" + id));
        }
        return hits;
    }
}
