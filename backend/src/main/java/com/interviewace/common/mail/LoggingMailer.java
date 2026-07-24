package com.interviewace.common.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Default mailer: logs the email instead of sending (no SMTP configured). */
@Component
public class LoggingMailer implements Mailer {

    private static final Logger log = LoggerFactory.getLogger(LoggingMailer.class);

    @Override
    public void send(String to, String subject, String body) {
        log.info("MAIL (not sent — no SMTP configured)\n  to: {}\n  subject: {}\n  body: {}", to, subject, body);
    }

    @Override
    public void sendHtml(String to, String subject, String htmlBody) {
        log.info("HTML MAIL (not sent — no SMTP configured)\n  to: {}\n  subject: {}\n  ({} chars of HTML)",
            to, subject, htmlBody == null ? 0 : htmlBody.length());
    }
}
