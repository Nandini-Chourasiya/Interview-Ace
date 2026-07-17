package com.interviewace.domaincatalog;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Public domain suggestions. Lives under /api/public so the onboarding wizard
 * can load the pool before the new user has authenticated (they sign up on the
 * final step).
 */
@RestController
@RequestMapping("/api/public/domains")
public class DomainController {

    private final DomainService domains;

    public DomainController(DomainService domains) {
        this.domains = domains;
    }

    @GetMapping
    public List<String> list() {
        return domains.allNames();
    }
}
