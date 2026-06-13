package com.interviewace.community.dto;

import jakarta.validation.constraints.Size;

import java.util.Set;

public record UpdatePostDto(
    @Size(max = 220) String title,
    @Size(max = 8000) String body,
    @Size(max = 6) Set<@Size(max = 40) String> tags
) {}
