package com.interviewace.gd;

import com.interviewace.gd.domain.GdRoom;
import com.interviewace.gd.domain.RoomStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface GdRoomRepository extends JpaRepository<GdRoom, Long> {

    Optional<GdRoom> findByRoomCode(String roomCode);

    Page<GdRoom> findByStatusInOrderByCreatedAtDesc(List<RoomStatus> statuses, Pageable pageable);

    Page<GdRoom> findByCategoryAndStatusInOrderByCreatedAtDesc(
        String category, List<RoomStatus> statuses, Pageable pageable);

    /**
     * Returns rooms that are not full yet — first WAITING, then ACTIVE.
     * Used by the quick-join matcher. Split into an all-category and a
     * category-filtered variant: a bare `:category IS NULL` parameter gives
     * PostgreSQL no type context and fails at runtime ("could not determine
     * data type of parameter"), so the null case is a separate query.
     */
    @Query("""
        SELECT r FROM GdRoom r
        WHERE r.status IN ('WAITING','ACTIVE')
          AND (SELECT COUNT(p) FROM GdParticipant p
               WHERE p.roomId = r.id AND p.leftAt IS NULL) < r.maxMembers
        ORDER BY r.status DESC, r.createdAt ASC
        """)
    List<GdRoom> findJoinable();

    @Query("""
        SELECT r FROM GdRoom r
        WHERE r.status IN ('WAITING','ACTIVE')
          AND r.category = :category
          AND (SELECT COUNT(p) FROM GdParticipant p
               WHERE p.roomId = r.id AND p.leftAt IS NULL) < r.maxMembers
        ORDER BY r.status DESC, r.createdAt ASC
        """)
    List<GdRoom> findJoinableByCategory(@Param("category") String category);

    List<GdRoom> findByStatusAndEndsAtBefore(RoomStatus status, Instant cutoff);
}
