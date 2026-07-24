package com.interviewace.common.mail;

/**
 * Outbound email abstraction. The default implementation logs messages
 * (safe for development and environments without SMTP); swap in an
 * SMTP/SES-backed bean in production by providing another @Primary Mailer.
 *
 * Sending must never throw: implementations log failures and swallow them so an
 * email can never break the business flow (booking, payment) that triggered it.
 */
public interface Mailer {

    /** Plain-text email. */
    void send(String to, String subject, String body);

    /**
     * HTML email (mobile-friendly templates — booking confirmation, reminders).
     * Falls back to logging when no SMTP is configured.
     */
    void sendHtml(String to, String subject, String htmlBody);
}
