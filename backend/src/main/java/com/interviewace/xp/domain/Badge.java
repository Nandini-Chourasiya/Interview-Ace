package com.interviewace.xp.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "badge")
public class Badge {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 60)
    private String slug;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(length = 200)
    private String description;

    @Column(length = 20)
    private String icon;

    @Column(length = 20)
    private String color;

    @Column(length = 200)
    private String criteria;

    /** Whether this badge can be earned more than once (streaks, 90%+ scores). */
    @Column(name = "is_repeatable", nullable = false)
    private boolean repeatable = false;

    public Long getId() { return id; }
    public String getSlug() { return slug; }
    public String getName() { return name; }
    public String getDescription() { return description; }
    public String getIcon() { return icon; }
    public String getColor() { return color; }
    public String getCriteria() { return criteria; }
    public boolean isRepeatable() { return repeatable; }
}
