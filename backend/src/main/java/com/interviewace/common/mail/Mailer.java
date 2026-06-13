package com.interviewace.common.mail;

/**
 * Outbound email abstraction. The default implementation logs messages
 * (safe for development and environments without SMTP); swap in an
 * SMTP/SES-backed bean in production by providing another @Primary Mailer.
 */
public interface Mailer {
    void send(String to, String subject, String body);
}
