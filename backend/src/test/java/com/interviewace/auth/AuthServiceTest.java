package com.interviewace.auth;

import com.interviewace.common.ApiException;
import com.interviewace.common.mail.Mailer;
import com.interviewace.security.JwtService;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AuthServiceTest {

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4); // low cost for test speed
    private UserRepository users;
    private AuthService auth;
    private User user;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        auth = new AuthService(
            users,
            mock(DeveloperProfileRepository.class),
            mock(ProfessionalProfileRepository.class),
            mock(RefreshTokenRepository.class),
            mock(AuthTokenRepository.class),
            mock(RegistrationOtpRepository.class),
            mock(Mailer.class),
            encoder,
            mock(JwtService.class)
        );
        user = new User();
        user.setEmail("dev@example.com");
        user.setName("Dev");
        user.setRole(Role.DEVELOPER);
        user.setPasswordHash(encoder.encode("correct-horse-8"));
        when(users.findById(1L)).thenReturn(Optional.of(user));
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void changePassword_succeedsWithCorrectCurrentPassword() {
        auth.changePassword(1L, "correct-horse-8", "new-password-9");
        assertTrue(encoder.matches("new-password-9", user.getPasswordHash()));
        assertFalse(encoder.matches("correct-horse-8", user.getPasswordHash()));
    }

    @Test
    void changePassword_rejectsWrongCurrentPassword() {
        ApiException ex = assertThrows(ApiException.class,
            () -> auth.changePassword(1L, "wrong-password", "new-password-9"));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        // hash unchanged
        assertTrue(encoder.matches("correct-horse-8", user.getPasswordHash()));
    }

    @Test
    void changePassword_unknownUserIs404() {
        when(users.findById(99L)).thenReturn(Optional.empty());
        ApiException ex = assertThrows(ApiException.class,
            () -> auth.changePassword(99L, "x", "new-password-9"));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    @Test
    void signup_rejectsAdminRole() {
        when(users.existsByEmailIgnoreCase(anyString())).thenReturn(false);
        var req = new com.interviewace.auth.dto.SignupRequest("a@b.com", "password-123", "A", Role.ADMIN);
        ApiException ex = assertThrows(ApiException.class, () -> auth.signup(req));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void signup_rejectsDuplicateEmail() {
        when(users.existsByEmailIgnoreCase("a@b.com")).thenReturn(true);
        var req = new com.interviewace.auth.dto.SignupRequest("a@b.com", "password-123", "A", Role.DEVELOPER);
        ApiException ex = assertThrows(ApiException.class, () -> auth.signup(req));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        Mockito.verify(users, Mockito.never()).save(any());
    }
}
