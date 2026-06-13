package com.interviewace.community.dto;

import com.interviewace.community.domain.PostComment;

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
