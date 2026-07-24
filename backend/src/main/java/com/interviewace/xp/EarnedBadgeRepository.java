package com.interviewace.xp;

import com.interviewace.xp.domain.EarnedBadge;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface EarnedBadgeRepository extends JpaRepository<EarnedBadge, EarnedBadge.Key> {
    List<EarnedBadge> findByUserId(Long userId);
    boolean existsByUserIdAndBadgeId(Long userId, Long badgeId);
    Optional<EarnedBadge> findByUserIdAndBadgeId(Long userId, Long badgeId);
}
