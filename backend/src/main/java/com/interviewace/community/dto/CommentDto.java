package com.interviewace.community.dto;


import java.time.Instant;

public record CommentDto(
    Long id,
    Long postId,
    Long authorId,
    String authorName,
    String authorAvatarUrl,
    String body,
    Instant createdAt
) {}
