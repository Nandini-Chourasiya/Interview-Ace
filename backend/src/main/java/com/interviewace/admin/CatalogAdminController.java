package com.interviewace.admin;

import com.interviewace.audit.AuditService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Admin management of the skill and interview-domain catalogs. */
@RestController
@RequestMapping("/api/admin/catalog")
@PreAuthorize("hasRole('ADMIN')")
public class CatalogAdminController {

    private final CatalogAdminService catalog;
    private final AuditService audit;

    public CatalogAdminController(CatalogAdminService catalog, AuditService audit) {
        this.catalog = catalog;
        this.audit = audit;
    }

    @GetMapping("/skills")
    public List<CatalogItemDto> skills() {
        return catalog.skills();
    }

    @PostMapping("/skills")
    public CatalogItemDto addSkill(@RequestBody Map<String, String> body) {
        CatalogItemDto item = catalog.addSkill(body.get("name"));
        audit.log("CATALOG_SKILL_ADDED", "skill", item.id(), item.name());
        return item;
    }

    @DeleteMapping("/skills/{id}")
    public void deleteSkill(@PathVariable Long id) {
        catalog.deleteSkill(id);
        audit.log("CATALOG_SKILL_REMOVED", "skill", id, null);
    }

    @GetMapping("/domains")
    public List<CatalogItemDto> domains() {
        return catalog.domains();
    }

    @PostMapping("/domains")
    public CatalogItemDto addDomain(@RequestBody Map<String, String> body) {
        CatalogItemDto item = catalog.addDomain(body.get("name"));
        audit.log("CATALOG_DOMAIN_ADDED", "domain", item.id(), item.name());
        return item;
    }

    @DeleteMapping("/domains/{id}")
    public void deleteDomain(@PathVariable Long id) {
        catalog.deleteDomain(id);
        audit.log("CATALOG_DOMAIN_REMOVED", "domain", id, null);
    }
}
