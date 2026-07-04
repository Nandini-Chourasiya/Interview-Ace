package com.interviewace.xp;

import com.interviewace.xp.domain.XpEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface XpEventRepository extends JpaRepository<XpEvent, Long> {
}
