package com.interviewace.auth.dto;

/**
 * Outcome of a password check at sign-in. For regular users, credentials alone
 * never yield tokens: an OTP challenge is issued ({@code otpRequired} = true)
 * and the client must exchange {@code challengeId} + the emailed 6-digit code
 * at /api/auth/login/otp. Admins (exempt, so a mail outage can't lock out the
 * back office) receive their tokens directly in {@code auth}.
 */
public record LoginResult(
    boolean otpRequired,
    String challengeId,
    String email,
    Long expiresInSec,
    AuthResponse auth
) {
    public static LoginResult challenge(String challengeId, String email, long expiresInSec) {
        return new LoginResult(true, challengeId, email, expiresInSec, null);
    }
    public static LoginResult direct(AuthResponse auth) {
        return new LoginResult(false, null, null, null, auth);
    }
}
