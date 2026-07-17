package com.interviewace.auth.dto;

import com.interviewace.user.domain.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record SignupRequest(
    @Email @NotBlank @Size(max = 320) String email,
    @NotBlank @Size(min = 8, max = 100)
    @Pattern(regexp = SignupRequest.PASSWORD_COMPLEXITY, message = SignupRequest.PASSWORD_MESSAGE)
    String password,
    @NotBlank @Size(max = 120) String name,
    @NotNull Role role
) {
    /** At least one lowercase, one uppercase, and one special (non-alphanumeric) character. */
    public static final String PASSWORD_COMPLEXITY = "^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).*$";
    public static final String PASSWORD_MESSAGE =
        "Password must include an uppercase letter, a lowercase letter, and a special character";
}
