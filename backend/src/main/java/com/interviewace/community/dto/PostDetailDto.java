package com.interviewace.community.dto;

import com.interviewace.community.domain.PostType;

import java.time.Instant;
import java.util.Set;

public record PostDetailDto(
    Long id,
    Long authorId,
    String authorName,
    String authorAvatarUrl,
    PostType type,
    String title,
    String body,
    Integer upvoteCount,
    Integer commentCount,
    Set<String> tags,
    Instant createdAt,
    Instant updatedAt,
    Short myVote
) {}
