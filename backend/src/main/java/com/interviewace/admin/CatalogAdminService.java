package com.interviewace.admin;

import com.interviewace.common.ApiException;
import com.interviewace.domaincatalog.DomainCatalogRepository;
import com.interviewace.domaincatalog.domain.DomainCatalog;
import com.interviewace.skill.SkillCatalogRepository;
import com.interviewace.skill.domain.SkillCatalog;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Admin management of the shared suggestion catalogs (skills, interview
 * domains). The public read endpoints and onboarding append-flow are unchanged;
 * this only adds admin add/remove on top of the same tables.
 */
@Service
public class CatalogAdminService {

    private static final int MAX_SKILL_LEN = 80;
    private static final int MAX_DOMAIN_LEN = 40;

    private final SkillCatalogRepository skills;
    private final DomainCatalogRepository domains;

    public CatalogAdminService(SkillCatalogRepository skills, DomainCatalogRepository domains) {
        this.skills = skills;
        this.domains = domains;
    }

    /* ── skills ── */

    @Transactional(readOnly = true)
    public List<CatalogItemDto> skills() {
        return skills.findAllByOrderByNameAsc().stream()
            .map(s -> new CatalogItemDto(s.getId(), s.getName())).toList();
    }

    @Transactional
    public CatalogItemDto addSkill(String name) {
        String n = clean(name, MAX_SKILL_LEN, "Skill");
        if (skills.existsByNameIgnoreCase(n)) throw ApiException.conflict("That skill already exists");
        SkillCatalog saved = skills.save(new SkillCatalog(n));
        return new CatalogItemDto(saved.getId(), saved.getName());
    }

    @Transactional
    public void deleteSkill(Long id) {
        if (!skills.existsById(id)) throw ApiException.notFound("Skill");
        skills.deleteById(id);
    }

    /* ── domains ── */

    @Transactional(readOnly = true)
    public List<CatalogItemDto> domains() {
        return domains.findAllByOrderByNameAsc().stream()
            .map(d -> new CatalogItemDto(d.getId(), d.getName())).toList();
    }

    @Transactional
    public CatalogItemDto addDomain(String name) {
        String n = clean(name, MAX_DOMAIN_LEN, "Domain");
        if (domains.existsByNameIgnoreCase(n)) throw ApiException.conflict("That domain already exists");
        DomainCatalog saved = domains.save(new DomainCatalog(n));
        return new CatalogItemDto(saved.getId(), saved.getName());
    }

    @Transactional
    public void deleteDomain(Long id) {
        if (!domains.existsById(id)) throw ApiException.notFound("Domain");
        domains.deleteById(id);
    }

    private String clean(String name, int max, String label) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty()) throw ApiException.badRequest(label + " name is required");
        if (n.length() > max) throw ApiException.badRequest(label + " name is too long (max " + max + ")");
        return n;
    }
}
