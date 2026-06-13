package com.interviewace.auth.dto;

import com.interviewace.user.domain.Role;
import jakarta.validation.constraints.NotBlank;

public record GoogleAuthRequest(
    @NotBlank String idToken,
    Role role  // optional — required only on first signup; ignored if user already exists
) {}
