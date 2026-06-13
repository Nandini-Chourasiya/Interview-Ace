package com.interviewace.user;

import com.interviewace.user.domain.DeveloperProfile;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DeveloperProfileRepository extends JpaRepository<DeveloperProfile, Long> {

    /** How many developers have strictly more XP — used for Top-100 badge checks. */
    long countByXpGreaterThan(Integer xp);
}
