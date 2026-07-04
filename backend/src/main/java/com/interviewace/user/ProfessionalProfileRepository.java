package com.interviewace.user;

import com.interviewace.user.domain.ProfessionalProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ProfessionalProfileRepository extends JpaRepository<ProfessionalProfile, Long> {
    @Query("SELECT p FROM ProfessionalProfile p WHERE p.available = true ORDER BY p.ratingAvg DESC")
    List<ProfessionalProfile> findAvailable();

    /**
     * Recomputes rating aggregates atomically in the database. A read-modify-
     * write via the entity would race concurrent review submissions on the
     * @Version column and roll back the caller's whole transaction (losing the
     * just-inserted review); a single UPDATE serialises on the row lock instead.
     */
    @org.springframework.data.jpa.repository.Modifying
    @Query(value = """
        UPDATE professional_profile SET
          rating_avg = (SELECT ROUND(AVG(CAST(rating AS numeric)), 2) FROM review WHERE ratee_id = :id),
          review_count = (SELECT COUNT(*) FROM review WHERE ratee_id = :id)
        WHERE user_id = :id
        """, nativeQuery = true)
    void recomputeRatingAggregates(@org.springframework.data.repository.query.Param("id") Long professionalId);
}
