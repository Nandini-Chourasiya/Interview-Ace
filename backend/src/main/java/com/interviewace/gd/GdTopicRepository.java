package com.interviewace.gd;

import com.interviewace.gd.domain.GdTopic;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GdTopicRepository extends JpaRepository<GdTopic, Long> {
    List<GdTopic> findByActiveTrue();
    List<GdTopic> findByActiveTrueAndCategory(String category);
}
