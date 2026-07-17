package com.interviewace.domaincatalog;

import com.interviewace.domaincatalog.domain.DomainCatalog;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;

/**
 * Read/append access to the shared interview-domain catalog. New custom
 * domains are added case-insensitively; the base set is seeded via Flyway (V19).
 */
@Service
public class DomainService {

    private final DomainCatalogRepository repo;
    // Self-reference (proxy) so addOne's REQUIRES_NEW actually takes effect when
    // called from addAll within the same bean.
    private final DomainService self;

    public DomainService(DomainCatalogRepository repo, @Lazy DomainService self) {
        this.repo = repo;
        this.self = self;
    }

    @Transactional(readOnly = true)
    public List<String> allNames() {
        return repo.findAllByOrderByNameAsc().stream().map(DomainCatalog::getName).toList();
    }

    /**
     * Best-effort catalog population. Each name is inserted in its OWN
     * transaction (REQUIRES_NEW) so a unique-constraint race can never poison or
     * roll back the caller's transaction (e.g. the profile save). Any failure is
     * swallowed — the domain is already present, or will be added next time.
     */
    public void addAll(Collection<String> names) {
        if (names == null) return;
        for (String raw : names) {
            if (raw == null) continue;
            String name = raw.trim();
            if (name.isEmpty() || name.length() > 40) continue;
            try {
                self.addOne(name);
            } catch (Exception ignored) {
                // Raced insert / transient failure — never affects the caller.
            }
        }
    }

    /** Inserts one domain in an isolated transaction. Public for proxying only. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void addOne(String name) {
        if (repo.existsByNameIgnoreCase(name)) return;
        repo.save(new DomainCatalog(name));
    }
}
