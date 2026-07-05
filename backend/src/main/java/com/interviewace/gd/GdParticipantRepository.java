package com.interviewace.gd;

import com.interviewace.gd.domain.GdParticipant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GdParticipantRepository extends JpaRepository<GdParticipant, Long> {

    List<GdParticipant> findByRoomIdAndLeftAtIsNull(Long roomId);

    List<GdParticipant> findByRoomId(Long roomId);

    Optional<GdParticipant> findByRoomIdAndUserIdAndLeftAtIsNull(Long roomId, Long userId);

    List<GdParticipant> findByUserIdAndLeftAtIsNull(Long userId);

    Optional<GdParticipant> findByRoomIdAndUserId(Long roomId, Long userId);

    List<GdParticipant> findTop50ByUserIdOrderByJoinedAtDesc(Long userId);

    long countByRoomIdAndLeftAtIsNull(Long roomId);

    long countByUserId(Long userId);
}
