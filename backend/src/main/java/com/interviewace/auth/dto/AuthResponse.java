package com.interviewace.auth.dto;

import com.interviewace.user.domain.Role;

public record AuthResponse(
    String accessToken,
    String refreshToken,
    long expiresInSeconds,
    UserSummary user
) {
    public record UserSummary(Long id, String email, String name, Role role, String avatarUrl) {}
}
