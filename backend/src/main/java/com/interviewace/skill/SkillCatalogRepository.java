package com.interviewace.skill;

import com.interviewace.skill.domain.SkillCatalog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SkillCatalogRepository extends JpaRepository<SkillCatalog, Long> {
    boolean existsByNameIgnoreCase(String name);
    List<SkillCatalog> findAllByOrderByNameAsc();
}
