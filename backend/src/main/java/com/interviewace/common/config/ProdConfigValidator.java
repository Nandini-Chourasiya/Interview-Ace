package com.interviewace.common.config;

import com.interviewace.ai.config.AiProperties;
import com.interviewace.payment.config.RazorpayProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Fail-closed configuration guard for the prod profile. Several subsystems
 * degrade to a "mock" mode when their secrets are absent — safe in dev,
 * dangerous in production (e.g. mock payment mode accepts fabricated
 * signatures). Refuse to boot rather than run in that state.
 */
@Component
@Profile("prod")
public class ProdConfigValidator implements InitializingBean {

    private static final Logger log = LoggerFactory.getLogger(ProdConfigValidator.class);

    private final RazorpayProperties razorpay;
    private final AiProperties ai;
    private final Environment env;

    public ProdConfigValidator(RazorpayProperties razorpay, AiProperties ai, Environment env) {
        this.razorpay = razorpay;
        this.ai = ai;
        this.env = env;
    }

    @Override
    public void afterPropertiesSet() {
        if (!razorpay.isConfigured()) {
            throw new IllegalStateException(
                "FATAL: Razorpay is not configured (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET). "
                + "Without credentials the payment client runs in mock mode, which accepts "
                + "fabricated signatures. Refusing to start in prod.");
        }
        if (razorpay.getWebhookSecret() == null || razorpay.getWebhookSecret().isBlank()) {
            throw new IllegalStateException(
                "FATAL: RAZORPAY_WEBHOOK_SECRET is not set. Webhook signature verification "
                + "would accept any non-blank signature. Refusing to start in prod.");
        }
        if (!ai.useRealAi() && !ai.isAllowMock()) {
            log.warn("No AI provider key configured (GEMINI_API_KEY / ANTHROPIC_API_KEY): "
                + "AI interviews will return 503 until one is set.");
        }
        if (env.getProperty("CLOUDINARY_URL") == null) {
            log.warn("CLOUDINARY_URL is not set — file uploads will use local disk, which "
                + "does not survive restarts or scale across instances on this host.");
        }
        log.info("Prod configuration validated: payments live, AI provider {}",
            ai.useRealAi() ? "configured" : "NOT configured");
    }
}
