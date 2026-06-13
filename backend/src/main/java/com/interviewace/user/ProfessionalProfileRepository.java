package com.interviewace.user;

import com.interviewace.user.domain.ProfessionalProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ProfessionalProfileRepository extends JpaRepository<ProfessionalProfile, Long> {
    @Query("SELECT p FROM ProfessionalProfile p WHERE p.available = true ORDER BY p.ratingAvg DESC")
    List<ProfessionalProfile> findAvailable();
}
