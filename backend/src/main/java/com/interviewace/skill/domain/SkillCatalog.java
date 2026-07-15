package com.interviewace.skill.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * Shared, persistent catalog of skill suggestions. Seeded with a base set;
 * custom skills a user types during onboarding are added here so that later
 * users see them in the suggestion chips too (not session-only).
 */
@Entity
@Table(name = "skill_catalog")
public class SkillCatalog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String name;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected SkillCatalog() {}

    public SkillCatalog(String name) {
        this.name = name;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public Instant getCreatedAt() { return createdAt; }
}
