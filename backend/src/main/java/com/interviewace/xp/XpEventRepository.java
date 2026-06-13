package com.interviewace.xp;

import com.interviewace.xp.domain.XpEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface XpEventRepository extends JpaRepository<XpEvent, Long> {

    /** [userId, xpSum] for awards since the cutoff, highest first. */
    @Query("""
        SELECT e.userId, SUM(e.amount) FROM XpEvent e
        WHERE e.createdAt > :since
        GROUP BY e.userId
        ORDER BY SUM(e.amount) DESC
        """)
    List<Object[]> sumsSince(@Param("since") Instant since);
}
