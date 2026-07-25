package com.interviewace.common.mail;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.*;

/**
 * With SMTP configured there are three {@link Mailer} beans in the context, and
 * {@code @Primary} moved from {@link SmtpMailer} to {@link TransactionAwareMailer}.
 * This pins that rewiring: injection must stay unambiguous, and the wrapper must
 * resolve to the real sender rather than silently falling back to the logging
 * mailer — which would look healthy while delivering nothing.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:mailwiring;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
    "spring.mail.host=smtp.example.test",
    "spring.mail.port=587",
})
@ActiveProfiles("dev")
class TransactionAwareMailerSmtpWiringTest {

    @Autowired Mailer injected;
    @Autowired TransactionAwareMailer wrapper;

    @Test
    void injectingMailerYieldsTheTransactionAwareWrapper() {
        assertInstanceOf(TransactionAwareMailer.class, injected);
    }

    /**
     * The delegate is the Spring bean, which @Async wraps in a JDK dynamic proxy
     * — a Mailer that is NOT assignable to SmtpMailer. Unwrap to the target class
     * rather than asserting on the proxy's own type.
     */
    @Test
    void theWrapperDelegatesToSmtpWhenAHostIsConfigured() {
        Class<?> target = org.springframework.aop.support.AopUtils.getTargetClass(wrapper.delegate());
        assertEquals(SmtpMailer.class, target,
            "with SMTP configured the wrapper must not fall back to LoggingMailer");
    }

    /** The proxy must still satisfy the interface everything is written against. */
    @Test
    void theDelegateIsStillAMailer() {
        assertInstanceOf(Mailer.class, wrapper.delegate());
    }
}
