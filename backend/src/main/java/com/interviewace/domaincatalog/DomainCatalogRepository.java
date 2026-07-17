package com.interviewace.domaincatalog;

import com.interviewace.domaincatalog.domain.DomainCatalog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DomainCatalogRepository extends JpaRepository<DomainCatalog, Long> {
    boolean existsByNameIgnoreCase(String name);
    List<DomainCatalog> findAllByOrderByNameAsc();
}
