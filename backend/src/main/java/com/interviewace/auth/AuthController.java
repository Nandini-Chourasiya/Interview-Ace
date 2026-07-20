package com.interviewace.auth;

import com.interviewace.auth.dto.AuthResponse;
import com.interviewace.auth.dto.GoogleAuthRequest;
import com.interviewace.auth.dto.LoginRequest;
import com.interviewace.auth.dto.RefreshRequest;
import com.interviewace.auth.dto.SignupRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;
    private final GoogleTokenVerifier googleVerifier;

    public AuthController(AuthService auth, GoogleTokenVerifier googleVerifier) {
        this.auth = auth;
        this.googleVerifier = googleVerifier;
    }

    @PostMapping("/signup")
    public ResponseEntity<AuthResponse> signup(@Valid @RequestBody SignupRequest req) {
        return ResponseEntity.ok(auth.signup(req));
    }

    public record RegisterOtpSendRequest(
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Email String email) {}
    public record RegisterOtpVerifyRequest(
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Email String email,
        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Pattern(regexp = "\\d{6}", message = "Code must be 6 digits")
        String code) {}

    /** Step 1 of onboarding: email a verification code to a prospective user. */
    @PostMapping("/register/otp/send")
    public ResponseEntity<Void> sendRegistrationOtp(@Valid @RequestBody RegisterOtpSendRequest req) {
        auth.sendRegistrationOtp(req.email());
        return ResponseEntity.noContent().build();
    }

    /** Confirm the emailed code before the account is created. */
    @PostMapping("/register/otp/verify")
    public ResponseEntity<Void> verifyRegistrationOtp(@Valid @RequestBody RegisterOtpVerifyRequest req) {
        auth.verifyRegistrationOtp(req.email(), req.code());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/login")
    public ResponseEntity<com.interviewace.auth.dto.LoginResult> login(@Valid @RequestBody LoginRequest req) {
        return ResponseEntity.ok(auth.login(req));
    }

    public record OtpVerifyRequest(
        @jakarta.validation.constraints.NotBlank String challengeId,
        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Pattern(regexp = "\\d{6}", message = "Code must be 6 digits")
        String code) {}

    /** Exchanges the sign-in challenge + emailed 6-digit code for tokens. */
    @PostMapping("/login/otp")
    public ResponseEntity<AuthResponse> loginOtp(@Valid @RequestBody OtpVerifyRequest req) {
        return ResponseEntity.ok(auth.verifyLoginOtp(req.challengeId(), req.code()));
    }

    @PostMapping("/google")
    public ResponseEntity<AuthResponse> google(@Valid @RequestBody GoogleAuthRequest req) {
        return ResponseEntity.ok(auth.loginWithGoogle(req, googleVerifier));
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(@Valid @RequestBody RefreshRequest req) {
        return ResponseEntity.ok(auth.refresh(req.refreshToken()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@Valid @RequestBody RefreshRequest req) {
        auth.logout(req.refreshToken());
        return ResponseEntity.noContent().build();
    }

    public record ForgotPasswordRequest(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Email String email) {}
    public record ResetPasswordRequest(@jakarta.validation.constraints.NotBlank String token,
                                       @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(min = 8, max = 100)
                                       @jakarta.validation.constraints.Pattern(regexp = com.interviewace.auth.dto.SignupRequest.PASSWORD_COMPLEXITY,
                                                                               message = com.interviewace.auth.dto.SignupRequest.PASSWORD_MESSAGE)
                                       String newPassword) {}
    public record VerifyEmailRequest(@jakarta.validation.constraints.NotBlank String token) {}
    public record ChangePasswordRequest(@jakarta.validation.constraints.NotBlank String currentPassword,
                                        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(min = 8, max = 100)
                                        @jakarta.validation.constraints.Pattern(regexp = com.interviewace.auth.dto.SignupRequest.PASSWORD_COMPLEXITY,
                                                                                message = com.interviewace.auth.dto.SignupRequest.PASSWORD_MESSAGE)
                                        String newPassword) {}

    /** Always 204 — never reveals whether the email exists. */
    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest req) {
        auth.forgotPassword(req.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        auth.resetPassword(req.token(), req.newPassword());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        auth.changePassword(com.interviewace.security.CurrentUser.id(), req.currentPassword(), req.newPassword());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/send-verification")
    public ResponseEntity<Void> sendVerification() {
        auth.sendVerification(com.interviewace.security.CurrentUser.id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verify-email")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest req) {
        auth.verifyEmail(req.token());
        return ResponseEntity.noContent().build();
    }
}
