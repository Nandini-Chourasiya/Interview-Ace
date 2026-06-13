package com.interviewace.ai;

import com.interviewace.ai.domain.AiReport;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiReportRepository extends JpaRepository<AiReport, Long> {
}
