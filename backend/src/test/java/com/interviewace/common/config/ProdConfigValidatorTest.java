package com.interviewace.common.config;

import com.interviewace.ai.config.AiProperties;
import com.interviewace.payment.config.RazorpayProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The prod boot guard. Several subsystems fall back to a mock or no-op mode when
 * their configuration is absent — safe in dev, silently destructive in prod. This
 * validator is the only thing standing between that state and a live deploy, so
 * it needs its own coverage: an untested guard can stop guarding without anyone
 * noticing, which is the same class of failure it exists to prevent.
 */
class ProdConfigValidatorTest {

    /** Razorpay fully configured, so tests reach the check under examination. */
    private static RazorpayProperties razorpayConfigured() {
        RazorpayProperties p = new RazorpayProperties();
        p.setKeyId("rzp_live_key");
        p.setKeySecret("live_secret");
        p.setWebhookSecret("webhook_secret");
        return p;
    }

    private static ProdConfigValidator validator(RazorpayProperties razorpay, MockEnvironment env) {
        return new ProdConfigValidator(razorpay, new AiProperties(), env);
    }

    /** An environment that satisfies every check. */
    private static MockEnvironment fullyConfiguredEnv() {
        return new MockEnvironment()
            .withProperty("spring.mail.host", "smtp.example.com")
            .withProperty("spring.mail.username", "apikey");
    }

    // ── mail (BLK-01) ────────────────────────────────────────────────────────

    @Test
    void refusesToStartWhenMailHostIsMissing() {
        IllegalStateException e = assertThrows(IllegalStateException.class,
            () -> validator(razorpayConfigured(), new MockEnvironment()).afterPropertiesSet());
        assertTrue(e.getMessage().contains("SPRING_MAIL_HOST"),
            "the message must name the variable an operator has to set: " + e.getMessage());
    }

    /**
     * A blank host is the subtler failure: {@code @ConditionalOnProperty} still
     * matches, so SmtpMailer loads and then fails on every send inside its own
     * catch block. Checking only for null would let this through.
     */
    @Test
    void refusesToStartWhenMailHostIsBlank() {
        MockEnvironment env = new MockEnvironment().withProperty("spring.mail.host", "   ");
        IllegalStateException e = assertThrows(IllegalStateException.class,
            () -> validator(razorpayConfigured(), env).afterPropertiesSet());
        assertTrue(e.getMessage().contains("SPRING_MAIL_HOST"), e.getMessage());
    }

    @Test
    void startsWhenMailHostIsConfigured() {
        assertDoesNotThrow(
            () -> validator(razorpayConfigured(), fullyConfiguredEnv()).afterPropertiesSet());
    }

    /**
     * Omitting credentials is legitimate for a relay that authenticates by IP,
     * so it must warn rather than block the deploy.
     */
    @Test
    void startsWhenMailUsernameIsMissing() {
        MockEnvironment env = new MockEnvironment().withProperty("spring.mail.host", "smtp.internal");
        assertDoesNotThrow(() -> validator(razorpayConfigured(), env).afterPropertiesSet());
    }

    // ── payments (existing guards must keep working) ─────────────────────────

    @Test
    void refusesToStartWhenRazorpayIsUnconfigured() {
        IllegalStateException e = assertThrows(IllegalStateException.class,
            () -> validator(new RazorpayProperties(), fullyConfiguredEnv()).afterPropertiesSet());
        assertTrue(e.getMessage().contains("Razorpay"), e.getMessage());
    }

    @Test
    void refusesToStartWhenWebhookSecretIsMissing() {
        RazorpayProperties razorpay = razorpayConfigured();
        razorpay.setWebhookSecret("");
        IllegalStateException e = assertThrows(IllegalStateException.class,
            () -> validator(razorpay, fullyConfiguredEnv()).afterPropertiesSet());
        assertTrue(e.getMessage().contains("RAZORPAY_WEBHOOK_SECRET"), e.getMessage());
    }

    /** Payments are checked before mail, so a doubly-broken config reports payments first. */
    @Test
    void reportsPaymentsBeforeMailWhenBothAreMisconfigured() {
        IllegalStateException e = assertThrows(IllegalStateException.class,
            () -> validator(new RazorpayProperties(), new MockEnvironment()).afterPropertiesSet());
        assertTrue(e.getMessage().contains("Razorpay"), e.getMessage());
    }
}
