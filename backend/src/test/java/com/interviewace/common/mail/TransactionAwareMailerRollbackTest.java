package com.interviewace.common.mail;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The same guarantee as {@link TransactionAwareMailerTest}, but driven by the
 * real transaction manager rather than a simulated commit — so it would catch a
 * regression that only appears under genuine transaction semantics.
 *
 * <p>Deliberately not {@code @Transactional}: the test needs to open and finish
 * its own transactions, since a test-managed one never commits.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:mailtx;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
class TransactionAwareMailerRollbackTest {

    @Autowired PlatformTransactionManager txManager;

    private final List<String> sent = new ArrayList<>();
    private final TransactionAwareMailer mailer = new TransactionAwareMailer(new Mailer() {
        @Override public void send(String to, String subject, String body) { sent.add(subject); }
        @Override public void sendHtml(String to, String subject, String html) { sent.add(subject); }
    });

    @Test
    void emailIsSentWhenTheTransactionCommits() {
        new TransactionTemplate(txManager).executeWithoutResult(status ->
            mailer.sendHtml("a@b.c", "committed", "<p>x</p>"));

        assertEquals(List.of("committed"), sent);
    }

    @Test
    void emailIsNotSentWhenTheTransactionRollsBack() {
        TransactionTemplate tx = new TransactionTemplate(txManager);

        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(status -> {
            mailer.sendHtml("a@b.c", "rolled back", "<p>x</p>");
            throw new IllegalStateException("business failure after the email was queued");
        }));

        assertTrue(sent.isEmpty(),
            "the email was queued before the failure and must never have been sent");
    }

    @Test
    void emailIsNotSentOnAnExplicitSetRollbackOnly() {
        new TransactionTemplate(txManager).executeWithoutResult(status -> {
            mailer.send("a@b.c", "marked for rollback", "x");
            status.setRollbackOnly();
        });

        assertTrue(sent.isEmpty());
    }

    /** The wrapper is the bean everything else injects. */
    @Test
    void theTransactionAwareMailerIsThePrimaryMailerBean(@Autowired Mailer injected) {
        assertInstanceOf(TransactionAwareMailer.class, injected);
    }
}
