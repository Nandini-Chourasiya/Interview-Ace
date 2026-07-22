package com.interviewace.auth;

import com.interviewace.auth.dto.AuthResponse;
import com.interviewace.auth.dto.LoginRequest;
import com.interviewace.auth.dto.SignupRequest;
import com.interviewace.common.ApiException;
import com.interviewace.security.JwtService;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;

@Service
@Transactional
public class AuthService {

    private final UserRepository users;
    private final DeveloperProfileRepository devProfiles;
    private final ProfessionalProfileRepository proProfiles;
    private final RefreshTokenRepository refreshTokens;
    private final AuthTokenRepository authTokens;
    private final RegistrationOtpRepository registrationOtps;
    private final com.interviewace.common.mail.Mailer mailer;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final SecureRandom random = new SecureRandom();

    @org.springframework.beans.factory.annotation.Value("${FRONTEND_URL:http://localhost:5180}")
    private String frontendUrl;

    public AuthService(UserRepository users,
                       DeveloperProfileRepository devProfiles,
                       ProfessionalProfileRepository proProfiles,
                       RefreshTokenRepository refreshTokens,
                       AuthTokenRepository authTokens,
                       RegistrationOtpRepository registrationOtps,
                       com.interviewace.common.mail.Mailer mailer,
                       PasswordEncoder encoder,
                       JwtService jwt) {
        this.users = users;
        this.devProfiles = devProfiles;
        this.proProfiles = proProfiles;
        this.refreshTokens = refreshTokens;
        this.authTokens = authTokens;
        this.registrationOtps = registrationOtps;
        this.mailer = mailer;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    /* ─────── Registration email verification (pre-signup) ─────── */

    /** How long a verified registration OTP stays usable for the final signup. */
    private static final long REGISTRATION_VERIFIED_WINDOW_SEC = 24 * 3600;

    /**
     * Emails a 6-digit code to a prospective user during onboarding step 1.
     * Rejects addresses that already have an account (they should sign in).
     */
    public void sendRegistrationOtp(String rawEmail) {
        String email = rawEmail.toLowerCase().trim();
        if (users.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("This email is already registered — please sign in instead.");
        }
        // Drop any earlier codes for this email so only the newest is valid.
        registrationOtps.deleteByEmailIgnoreCase(email);
        String code = String.format("%06d", random.nextInt(1_000_000));
        registrationOtps.save(new com.interviewace.auth.domain.RegistrationOtp(
            email, code, Instant.now().plusSeconds(OTP_TTL_SECONDS)));
        mailer.send(email, "Your InterviewAce verification code",
            "Welcome to InterviewAce!\n\nYour email verification code is: " + code
            + "\n\nEnter it on the sign-up page to continue. It expires in 10 minutes.");
    }

    /** Marks the email verified when the submitted code matches an unexpired one. */
    public void verifyRegistrationOtp(String rawEmail, String code) {
        String email = rawEmail.toLowerCase().trim();
        var otp = registrationOtps
            .findFirstByEmailIgnoreCaseAndCodeOrderByCreatedAtDesc(email, code.trim())
            .filter(com.interviewace.auth.domain.RegistrationOtp::isCodeUsable)
            .orElseThrow(() -> ApiException.badRequest(
                "That code is invalid or has expired — request a new one."));
        otp.setVerified(true);
        registrationOtps.save(otp);
    }

    public AuthResponse signup(SignupRequest req) {
        String email = req.email().toLowerCase().trim();
        if (users.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("Email already registered");
        }
        if (req.role() == Role.ADMIN) {
            throw ApiException.forbidden("Cannot register as ADMIN");
        }
        // Email ownership must have been proven with the step-1 registration
        // code. Checked here (not just in the UI) so the API can't be used to
        // create accounts on addresses the caller doesn't control.
        var verifiedOtp = registrationOtps
            .findFirstByEmailIgnoreCaseAndVerifiedTrueOrderByCreatedAtDesc(email)
            .filter(o -> o.getCreatedAt() != null
                && o.getCreatedAt().isAfter(Instant.now().minusSeconds(REGISTRATION_VERIFIED_WINDOW_SEC)))
            .orElseThrow(() -> ApiException.badRequest(
                "Please verify your email with the code we sent before creating your account."));

        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(encoder.encode(req.password()));
        user.setRole(req.role());
        user.setName(req.name().trim());
        // The code proved this mailbox belongs to the user — created verified.
        user.setEmailVerified(true);
        users.save(user);

        // Bootstrap the role-specific profile so subsequent /me calls work.
        if (req.role() == Role.DEVELOPER) {
            DeveloperProfile dp = new DeveloperProfile();
            dp.setUserId(user.getId());
            devProfiles.save(dp);
        } else if (req.role() == Role.PROFESSIONAL) {
            ProfessionalProfile pp = new ProfessionalProfile();
            pp.setUserId(user.getId());
            proProfiles.save(pp);
        }

        // Consume the verification so the code can't seed another account.
        registrationOtps.deleteByEmailIgnoreCase(email);

        return issueTokens(user);
    }

    /** OTP challenges expire after this many seconds (single-use). */
    public static final int OTP_TTL_SECONDS = 10 * 60;

    /** An admin-suspended account cannot start or refresh a session. */
    private void assertNotSuspended(User user) {
        if (user.isSuspended()) {
            throw ApiException.forbidden("This account has been suspended. Please contact support.");
        }
    }

    public com.interviewace.auth.dto.LoginResult login(LoginRequest req) {
        User user = users.findByEmailIgnoreCase(req.email().toLowerCase().trim())
            .orElseThrow(() -> ApiException.unauthorized("Invalid email or password"));
        if (!encoder.matches(req.password(), user.getPasswordHash())) {
            throw ApiException.unauthorized("Invalid email or password");
        }
        assertNotSuspended(user);
        // Admins skip the OTP so a mail outage can never lock out the back office.
        if (user.getRole() == Role.ADMIN) {
            refreshTokens.revokeAllForUser(user.getId());
            return com.interviewace.auth.dto.LoginResult.direct(issueTokens(user));
        }
        // Every sign-in requires an emailed 6-digit code. The challenge id and
        // the code are stored as one combined token ("challengeId:code") — the
        // combined string stays globally unique, and verification is a single
        // exact lookup. Guessing a code without the challenge id is useless,
        // and the /api/auth rate limit caps guesses with it.
        String challengeId = randomToken();
        String code = String.format("%06d", random.nextInt(1_000_000));
        authTokens.save(new com.interviewace.auth.domain.AuthToken(
            user.getId(), challengeId + ":" + code,
            com.interviewace.auth.domain.AuthToken.Purpose.LOGIN_OTP,
            Instant.now().plusSeconds(OTP_TTL_SECONDS)));
        mailer.send(user.getEmail(), "Your InterviewAce sign-in code",
            "Hi " + user.getName() + ",\n\nYour sign-in code is: " + code
            + "\n\nIt expires in 10 minutes and can be used once."
            + "\nIf you didn't try to sign in, you can ignore this email.");
        return com.interviewace.auth.dto.LoginResult.challenge(challengeId, user.getEmail(), OTP_TTL_SECONDS);
    }

    /** Exchanges a login challenge + emailed code for tokens. */
    public AuthResponse verifyLoginOtp(String challengeId, String code) {
        var t = authTokens.findByTokenAndPurpose(challengeId + ":" + code.trim(),
                com.interviewace.auth.domain.AuthToken.Purpose.LOGIN_OTP)
            .filter(com.interviewace.auth.domain.AuthToken::isUsable)
            .orElseThrow(() -> ApiException.unauthorized(
                "Invalid or expired code — sign in again to get a fresh one."));
        User user = users.findById(t.getUserId())
            .orElseThrow(() -> ApiException.unauthorized("User no longer exists"));
        t.setUsedAt(Instant.now());
        authTokens.save(t);
        // Entering a code that only the mailbox owner could know proves the
        // email — no separate verification link needed after this.
        if (!user.isEmailVerified()) {
            user.setEmailVerified(true);
            users.save(user);
        }
        // Revoke previous refresh tokens (simple session policy: one device at a time).
        refreshTokens.revokeAllForUser(user.getId());
        return issueTokens(user);
    }

    /**
     * Login or sign up via Google ID token.
     * If email exists → log them in.
     * If new → require a role and create a fresh user + role profile.
     */
    public AuthResponse loginWithGoogle(com.interviewace.auth.dto.GoogleAuthRequest req, GoogleTokenVerifier verifier) {
        var payload = verifier.verify(req.idToken());
        if (payload.email() == null || payload.email().isBlank()) {
            throw ApiException.unauthorized("Google account has no email");
        }
        var existing = users.findByEmailIgnoreCase(payload.email());
        User user;
        if (existing.isPresent()) {
            user = existing.get();
            assertNotSuspended(user);
            // Google has verified ownership of this mailbox — an account that
            // signed up with email/password but never clicked the link is
            // verified by this sign-in.
            if (!user.isEmailVerified() && payload.emailVerified()) {
                user.setEmailVerified(true);
                users.save(user);
            }
        } else {
            if (req.role() == null || req.role() == Role.ADMIN) {
                throw ApiException.badRequest("First-time Google sign-in requires a role (DEVELOPER or PROFESSIONAL)");
            }
            user = new User();
            user.setEmail(payload.email());
            // Google-auth users get a random unguessable password (they'll never use it).
            user.setPasswordHash(encoder.encode("g-" + java.util.UUID.randomUUID()));
            user.setRole(req.role());
            user.setName(payload.name() == null || payload.name().isBlank() ? "Google user" : payload.name());
            user.setAvatarUrl(payload.pictureUrl());
            user.setEmailVerified(payload.emailVerified());
            users.save(user);

            if (req.role() == Role.DEVELOPER) {
                DeveloperProfile dp = new DeveloperProfile();
                dp.setUserId(user.getId());
                devProfiles.save(dp);
            } else if (req.role() == Role.PROFESSIONAL) {
                ProfessionalProfile pp = new ProfessionalProfile();
                pp.setUserId(user.getId());
                proProfiles.save(pp);
            }
        }
        refreshTokens.revokeAllForUser(user.getId());
        return issueTokens(user);
    }

    public AuthResponse refresh(String token) {
        RefreshToken stored = refreshTokens.findByToken(token)
            .orElseThrow(() -> ApiException.unauthorized("Invalid refresh token"));
        if (stored.isRevoked() || stored.getExpiresAt().isBefore(Instant.now())) {
            throw ApiException.unauthorized("Refresh token expired");
        }
        User user = users.findById(stored.getUserId())
            .orElseThrow(() -> ApiException.unauthorized("User no longer exists"));
        assertNotSuspended(user); // a suspended user's session dies at the next refresh
        stored.setRevoked(true);
        return issueTokens(user);
    }

    public void logout(String refreshToken) {
        refreshTokens.findByToken(refreshToken).ifPresent(t -> t.setRevoked(true));
    }

    /* ─────── Password reset & email verification ─────── */

    /**
     * Always succeeds silently (no account enumeration). If the account
     * exists, a 30-minute single-use token is created and emailed.
     */
    public void forgotPassword(String email) {
        users.findByEmailIgnoreCase(email.toLowerCase().trim()).ifPresent(user -> {
            String token = randomToken();
            authTokens.save(new com.interviewace.auth.domain.AuthToken(
                user.getId(), token,
                com.interviewace.auth.domain.AuthToken.Purpose.PASSWORD_RESET,
                Instant.now().plusSeconds(30 * 60)));
            mailer.send(user.getEmail(), "Reset your InterviewAce password",
                "Hi " + user.getName() + ",\n\nReset your password here (valid 30 minutes):\n"
                + frontendUrl + "/reset-password?token=" + token
                + "\n\nIf you didn't request this, you can ignore this email.");
        });
    }

    public void resetPassword(String token, String newPassword) {
        var t = authTokens.findByTokenAndPurpose(token,
                com.interviewace.auth.domain.AuthToken.Purpose.PASSWORD_RESET)
            .filter(com.interviewace.auth.domain.AuthToken::isUsable)
            .orElseThrow(() -> ApiException.badRequest("This reset link is invalid or has expired."));
        User user = users.findById(t.getUserId())
            .orElseThrow(() -> ApiException.badRequest("This reset link is invalid or has expired."));
        user.setPasswordHash(encoder.encode(newPassword));
        users.save(user);
        t.setUsedAt(Instant.now());
        authTokens.save(t);
        // Force re-login everywhere — old sessions die with the old password.
        refreshTokens.revokeAllForUser(user.getId());
    }

    /** Change password for a logged-in user after verifying the current one. */
    public void changePassword(Long userId, String currentPassword, String newPassword) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (!encoder.matches(currentPassword, user.getPasswordHash())) {
            throw ApiException.unauthorized("Current password is incorrect");
        }
        user.setPasswordHash(encoder.encode(newPassword));
        users.save(user);
    }

    public void sendVerification(Long userId) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (user.isEmailVerified()) return;
        sendVerificationEmail(user);
    }

    /** Creates a 24-hour verification token and emails the link. */
    private void sendVerificationEmail(User user) {
        String token = randomToken();
        authTokens.save(new com.interviewace.auth.domain.AuthToken(
            user.getId(), token,
            com.interviewace.auth.domain.AuthToken.Purpose.EMAIL_VERIFY,
            Instant.now().plusSeconds(24 * 3600)));
        mailer.send(user.getEmail(), "Verify your InterviewAce email",
            "Hi " + user.getName() + ",\n\nConfirm your email (valid 24 hours):\n"
            + frontendUrl + "/verify-email?token=" + token);
    }

    public void verifyEmail(String token) {
        var t = authTokens.findByTokenAndPurpose(token,
                com.interviewace.auth.domain.AuthToken.Purpose.EMAIL_VERIFY)
            .filter(com.interviewace.auth.domain.AuthToken::isUsable)
            .orElseThrow(() -> ApiException.badRequest("This verification link is invalid or has expired."));
        users.findById(t.getUserId()).ifPresent(u -> { u.setEmailVerified(true); users.save(u); });
        t.setUsedAt(Instant.now());
        authTokens.save(t);
    }

    private AuthResponse issueTokens(User user) {
        String access = jwt.issueAccessToken(user);
        String refresh = randomToken();
        RefreshToken rt = new RefreshToken();
        rt.setUserId(user.getId());
        rt.setToken(refresh);
        rt.setExpiresAt(Instant.now().plus(jwt.getRefreshTtl()));
        refreshTokens.save(rt);
        return new AuthResponse(
            access,
            refresh,
            jwt.getAccessTtl().toSeconds(),
            new AuthResponse.UserSummary(user.getId(), user.getEmail(), user.getName(), user.getRole(), user.getAvatarUrl())
        );
    }

    private String randomToken() {
        byte[] buf = new byte[48];
        random.nextBytes(buf);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
    }
}
