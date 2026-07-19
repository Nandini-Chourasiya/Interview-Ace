package com.interviewace.session;

import com.interviewace.session.domain.Review;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    Optional<Review> findBySessionIdAndRaterId(Long sessionId, Long raterId);

    List<Review> findBySessionIdOrderByCreatedAtAsc(Long sessionId);

    Page<Review> findByRateeIdOrderByCreatedAtDesc(Long rateeId, Pageable pageable);

    List<Review> findByRateeIdOrderByCreatedAtDesc(Long rateeId);

    long countByRateeId(Long rateeId);
}
