package com.interviewace.common.mail;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Holds outbound email until the surrounding transaction commits.
 *
 * <p>Every email in this system is triggered from inside a {@code @Transactional}
 * service method, and the underlying mailer is {@code @Async}. The async proxy
 * hands the send to the executor at call time, not at commit — so the send raced
 * the transaction, and a rollback left the email already delivered. That produced
 * emails describing things that never happened: "Your refund has been completed"
 * for a refund with no database record, or a duplicate reminder batch.
 *
 * <p>This wrapper is the single point where that is fixed. It registers the send
 * as an {@code afterCommit} callback on the caller's thread — which is the only
 * thread that has the transaction context — and delegates to the real mailer from
 * there. With no transaction active it sends immediately, preserving the previous
 * behaviour for non-transactional callers.
 *
 * <p>The delegate keeps its own {@code @Async}, so the send still leaves the
 * request thread; it simply does so after the commit rather than before it.
 *
 * <p><b>Known limit:</b> this makes email consistent with the database, not
 * durable. If the process dies between commit and callback the email is lost.
 * Losing a notification is strictly better than sending a false one, and closing
 * the remaining gap needs a persistent outbox — a larger change, tracked
 * separately.
 */
@Component
@Primary
public class TransactionAwareMailer implements Mailer {

    private static final org.slf4j.Logger log =
        org.slf4j.LoggerFactory.getLogger(TransactionAwareMailer.class);

    private final Mailer delegate;

    /**
     * Picks the real mailer explicitly rather than by {@code @Primary}: SMTP when
     * it is configured, the logging fallback otherwise. Stating the precedence
     * here keeps it visible, since this wrapper is now the {@code @Primary} bean.
     */
    @org.springframework.beans.factory.annotation.Autowired
    public TransactionAwareMailer(
            @org.springframework.beans.factory.annotation.Qualifier("smtpMailer")
            ObjectProvider<Mailer> smtp,
            LoggingMailer logging) {
        // Qualified by bean NAME and typed as Mailer, not as SmtpMailer: because
        // SmtpMailer implements an interface, its @Async proxy is a JDK dynamic
        // proxy, which is a Mailer but is not assignable to SmtpMailer. Asking
        // for the concrete type throws at startup wherever SMTP is configured —
        // i.e. in production only.
        Mailer configured = smtp.getIfAvailable();
        this.delegate = configured != null ? configured : logging;
    }

    /** Test seam: inject a delegate directly. */
    TransactionAwareMailer(Mailer delegate) {
        this.delegate = delegate;
    }

    /** Test seam: which mailer this wrapper resolved to. */
    Mailer delegate() {
        return delegate;
    }

    @Override
    public void send(String to, String subject, String body) {
        onCommit(() -> delegate.send(to, subject, body));
    }

    @Override
    public void sendHtml(String to, String subject, String htmlBody) {
        onCommit(() -> delegate.sendHtml(to, subject, htmlBody));
    }

    /**
     * Runs after the current transaction commits, or immediately when there is no
     * transaction. A rollback simply never fires the callback, so no email is sent.
     */
    private static void onCommit(Runnable send) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            send.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    send.run();
                } catch (RuntimeException e) {
                    // Spring propagates exceptions thrown here to whoever called
                    // commit(). The data is already durable at this point, so
                    // letting a mail failure escape would report a failure for
                    // work that actually succeeded — and could have the caller
                    // retry it. Handing off to the async executor can genuinely
                    // fail (rejection during shutdown), so contain it.
                    log.error("Failed to dispatch email after commit: {}", e.getMessage(), e);
                }
            }
        });
    }
}
