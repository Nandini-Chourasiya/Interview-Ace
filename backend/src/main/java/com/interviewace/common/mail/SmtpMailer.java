package com.interviewace.common.mail;

import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/**
 * SMTP-backed mailer. Activates only when {@code spring.mail.host} is set
 * (e.g. via the SPRING_MAIL_HOST / SPRING_MAIL_USERNAME / SPRING_MAIL_PASSWORD
 * env vars); otherwise the LoggingMailer remains the only Mailer bean.
 * Failures are logged, never propagated — an email must not break the
 * business flow that triggered it.
 */
@Component
@ConditionalOnProperty(prefix = "spring.mail", name = "host")
public class SmtpMailer implements Mailer {
    // Not @Primary: TransactionAwareMailer is the primary Mailer and selects this
    // bean explicitly when SMTP is configured. Two primaries would be ambiguous.

    private static final Logger log = LoggerFactory.getLogger(SmtpMailer.class);

    /** Attempts per HTML send — one retry covers transient SMTP blips. */
    private static final int MAX_ATTEMPTS = 2;

    private final JavaMailSender sender;
    private final String from;

    public SmtpMailer(JavaMailSender sender,
                      @Value("${interviewace.mail.from:InterviewAce <no-reply@interviewace.app>}") String from) {
        this.sender = sender;
        this.from = from;
    }

    @Async
    @Override
    public void send(String to, String subject, String body) {
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(from);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(body);
            sender.send(msg);
        } catch (Exception e) {
            log.error("Failed to send mail to {} ({}): {}", to, subject, e.getMessage());
        }
    }

    /**
     * Send an HTML email, retrying once on a transient failure. Runs async and
     * never throws — a delivery failure is logged and swallowed so it can't
     * interrupt the booking/payment flow that triggered it.
     */
    @Async
    @Override
    public void sendHtml(String to, String subject, String htmlBody) {
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                MimeMessage msg = sender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(msg, "UTF-8");
                helper.setFrom(from);
                helper.setTo(to);
                helper.setSubject(subject);
                helper.setText(htmlBody, true); // html = true
                sender.send(msg);
                return;
            } catch (Exception e) {
                log.error("Failed to send HTML mail to {} ({}) — attempt {}/{}: {}",
                    to, subject, attempt, MAX_ATTEMPTS, e.getMessage());
                if (attempt < MAX_ATTEMPTS) {
                    try { Thread.sleep(1000L * attempt); }
                    catch (InterruptedException ie) { Thread.currentThread().interrupt(); return; }
                }
            }
        }
    }
}
