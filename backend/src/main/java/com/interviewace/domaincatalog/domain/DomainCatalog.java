package com.interviewace.domaincatalog.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * Shared, persistent catalog of interview-domain suggestions. Seeded with a
 * base set; custom domains a user types during onboarding are added here so
 * that later users see them in the suggestion chips too (not session-only).
 */
@Entity
@Table(name = "domain_catalog")
public class DomainCatalog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String name;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected DomainCatalog() {}

    public DomainCatalog(String name) {
        this.name = name;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public Instant getCreatedAt() { return createdAt; }
}
