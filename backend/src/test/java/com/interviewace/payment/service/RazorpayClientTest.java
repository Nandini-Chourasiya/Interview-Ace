package com.interviewace.payment.service;

import com.interviewace.payment.config.RazorpayProperties;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RazorpayClientTest {

    private static String hmac(String data, String key) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }

    private static RazorpayProperties configured() {
        RazorpayProperties p = new RazorpayProperties();
        p.setKeyId("rzp_test_key");
        p.setKeySecret("test_secret");
        p.setWebhookSecret("webhook_secret");
        return p;
    }

    // ── live mode ────────────────────────────────────────────────────────────

    @Test
    void liveMode_acceptsOnlyCorrectHmacSignature() throws Exception {
        RazorpayClient client = new RazorpayClient(configured());
        String good = hmac("order_1|pay_1", "test_secret");
        assertTrue(client.verifyPaymentSignature("order_1", "pay_1", good));
        assertFalse(client.verifyPaymentSignature("order_1", "pay_1", "deadbeef"));
        assertFalse(client.verifyPaymentSignature("order_1", "pay_1", null));
        // signature valid for a DIFFERENT order must not verify
        assertFalse(client.verifyPaymentSignature("order_2", "pay_1", good));
        // mock-style signatures must never pass in live mode
        assertFalse(client.verifyPaymentSignature("order_1", "pay_1", "mock_sig_anything"));
    }

    @Test
    void liveMode_webhookSignatureVerified() throws Exception {
        RazorpayClient client = new RazorpayClient(configured());
        String body = "{\"event\":\"payment.captured\"}";
        assertTrue(client.verifyWebhookSignature(body, hmac(body, "webhook_secret")));
        assertFalse(client.verifyWebhookSignature(body, "not-a-signature"));
        assertFalse(client.verifyWebhookSignature(body, hmac(body + "x", "webhook_secret")));
    }

    // ── mock mode (unconfigured — dev only; prod refuses to boot like this) ──

    @Test
    void mockMode_onlyAcceptsMockPrefixedSignatures() {
        RazorpayClient client = new RazorpayClient(new RazorpayProperties());
        assertFalse(client.isLive());
        assertTrue(client.verifyPaymentSignature("o", "p", "mock_sig_abc"));
        assertFalse(client.verifyPaymentSignature("o", "p", "real_looking_sig"));
        assertFalse(client.verifyPaymentSignature("o", "p", null));
    }

    @Test
    void mockMode_ordersArePrefixed() {
        RazorpayClient client = new RazorpayClient(new RazorpayProperties());
        assertTrue(client.createOrder(10_000, "r1").startsWith("mock_order_"));
    }
}
