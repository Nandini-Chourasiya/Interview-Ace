package com.interviewace.common.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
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
@Primary
@ConditionalOnProperty(prefix = "spring.mail", name = "host")
public class SmtpMailer implements Mailer {

    private static final Logger log = LoggerFactory.getLogger(SmtpMailer.class);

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
}
