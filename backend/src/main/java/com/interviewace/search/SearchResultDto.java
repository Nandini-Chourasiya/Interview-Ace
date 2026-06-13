package com.interviewace.search;

import java.util.List;

public record SearchResultDto(
    String query,
    int totalHits,
    List<Hit> professionals,
    List<Hit> posts,
    List<Hit> topics
) {
    public record Hit(
        String type,         // "professional" | "post" | "topic"
        Long id,
        String title,        // pro name | post title | topic title
        String subtitle,     // pro headline | post body excerpt | topic category
        String avatarUrl,
        String url           // canonical frontend URL
    ) {}
}
