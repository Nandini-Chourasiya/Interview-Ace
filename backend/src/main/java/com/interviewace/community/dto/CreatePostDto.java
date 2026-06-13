package com.interviewace.community.dto;

import com.interviewace.community.domain.PostType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record CreatePostDto(
    @NotNull PostType type,
    @NotBlank @Size(max = 220) String title,
    @NotBlank @Size(max = 8000) String body,
    @Size(max = 6) Set<@Size(max = 40) String> tags
) {}
