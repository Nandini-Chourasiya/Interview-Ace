package com.interviewace.skill;

import com.interviewace.skill.domain.SkillCatalog;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;

/**
 * Read/append access to the shared skill-suggestion catalog. New custom skills
 * are added case-insensitively; the base set is seeded via Flyway (V15).
 */
@Service
public class SkillService {

    private final SkillCatalogRepository repo;
    // Self-reference (proxy) so addOne's REQUIRES_NEW actually takes effect when
    // called from addAll within the same bean.
    private final SkillService self;

    public SkillService(SkillCatalogRepository repo, @Lazy SkillService self) {
        this.repo = repo;
        this.self = self;
    }

    @Transactional(readOnly = true)
    public List<String> allNames() {
        return repo.findAllByOrderByNameAsc().stream().map(SkillCatalog::getName).toList();
    }

    /**
     * Best-effort catalog population. Each name is inserted in its OWN
     * transaction (REQUIRES_NEW) so a unique-constraint race can never poison or
     * roll back the caller's transaction (e.g. the profile save). Any failure is
     * swallowed — the skill is already present, or will be added next time.
     */
    public void addAll(Collection<String> names) {
        if (names == null) return;
        for (String raw : names) {
            if (raw == null) continue;
            String name = raw.trim();
            if (name.isEmpty() || name.length() > 80) continue;
            try {
                self.addOne(name);
            } catch (Exception ignored) {
                // Raced insert / transient failure — never affects the caller.
            }
        }
    }

    /** Inserts one skill in an isolated transaction. Public for proxying only. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void addOne(String name) {
        if (repo.existsByNameIgnoreCase(name)) return;
        repo.save(new SkillCatalog(name));
    }
}
