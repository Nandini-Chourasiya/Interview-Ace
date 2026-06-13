package com.interviewace.gd;

import com.interviewace.gd.domain.GdMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GdMessageRepository extends JpaRepository<GdMessage, Long> {
    List<GdMessage> findByRoomIdOrderByCreatedAtAsc(Long roomId);
}
