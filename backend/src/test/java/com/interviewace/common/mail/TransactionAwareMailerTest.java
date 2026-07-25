package com.interviewace.common.mail;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Email must never describe a transaction that did not commit. These cover the
 * decision logic directly; {@link TransactionAwareMailerRollbackTest} proves the
 * same behaviour against a real transaction manager.
 */
class TransactionAwareMailerTest {

    /** Records what the real mailer would have been asked to send. */
    private static final class Recorder implements Mailer {
        final List<String> sent = new ArrayList<>();
        @Override public void send(String to, String subject, String body) { sent.add("text:" + subject); }
        @Override public void sendHtml(String to, String subject, String html) { sent.add("html:" + subject); }
    }

    private final Recorder recorder = new Recorder();
    private final TransactionAwareMailer mailer = new TransactionAwareMailer(recorder);

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    /** Simulates the transaction manager completing successfully. */
    private static void commit() {
        List.copyOf(TransactionSynchronizationManager.getSynchronizations())
            .forEach(TransactionSynchronization::afterCommit);
    }

    @Test
    void withoutATransactionTheEmailIsSentImmediately() {
        mailer.send("a@b.c", "No transaction", "body");
        mailer.sendHtml("a@b.c", "No transaction html", "<p>body</p>");

        assertEquals(List.of("text:No transaction", "html:No transaction html"), recorder.sent);
    }

    @Test
    void insideATransactionNothingIsSentUntilCommit() {
        TransactionSynchronizationManager.initSynchronization();

        mailer.send("a@b.c", "Deferred", "body");
        mailer.sendHtml("a@b.c", "Deferred html", "<p>body</p>");
        assertTrue(recorder.sent.isEmpty(), "the send must not race the commit");

        commit();
        assertEquals(List.of("text:Deferred", "html:Deferred html"), recorder.sent);
    }

    /**
     * The defect this class exists to prevent: a rollback used to leave the email
     * already delivered, describing state that was never persisted.
     */
    @Test
    void aRollbackSendsNothing() {
        TransactionSynchronizationManager.initSynchronization();

        mailer.sendHtml("a@b.c", "Your refund has been completed", "<p>…</p>");

        // No afterCommit: the transaction manager rolled back instead.
        TransactionSynchronizationManager.clearSynchronization();
        assertTrue(recorder.sent.isEmpty(), "a rolled-back transaction must send no email");
    }

    @Test
    void severalEmailsInOneTransactionAllFireInOrder() {
        TransactionSynchronizationManager.initSynchronization();

        mailer.send("a@b.c", "first", "1");
        mailer.send("d@e.f", "second", "2");
        mailer.sendHtml("g@h.i", "third", "3");

        commit();
        assertEquals(List.of("text:first", "text:second", "html:third"), recorder.sent);
    }

    /**
     * Spring propagates exceptions thrown from afterCommit to whoever called
     * commit(). By then the data is durable, so a mail failure escaping would
     * report failure for work that succeeded — and could have the caller retry
     * it. The callback must swallow and log instead.
     */
    @Test
    void aFailingSendCannotEscapeTheCommitCallback() {
        TransactionAwareMailer throwing = new TransactionAwareMailer(new Mailer() {
            @Override public void send(String to, String subject, String body) {
                throw new IllegalStateException("executor rejected the task");
            }
            @Override public void sendHtml(String to, String subject, String html) {
                throw new IllegalStateException("executor rejected the task");
            }
        });

        TransactionSynchronizationManager.initSynchronization();
        throwing.send("a@b.c", "boom", "body");
        throwing.sendHtml("a@b.c", "boom html", "<p>body</p>");

        assertDoesNotThrow(TransactionAwareMailerTest::commit,
            "a mail failure must never propagate out of the commit");
    }

    /** One failing email must not stop the others queued in the same transaction. */
    @Test
    void oneFailingSendDoesNotSuppressTheRest() {
        List<String> delivered = new ArrayList<>();
        TransactionAwareMailer mixed = new TransactionAwareMailer(new Mailer() {
            @Override public void send(String to, String subject, String body) {
                if ("bad".equals(subject)) throw new IllegalStateException("nope");
                delivered.add(subject);
            }
            @Override public void sendHtml(String to, String subject, String html) {
                delivered.add(subject);
            }
        });

        TransactionSynchronizationManager.initSynchronization();
        mixed.send("a@b.c", "bad", "1");
        mixed.send("a@b.c", "good", "2");
        commit();

        assertEquals(List.of("good"), delivered);
    }

    /** The captured arguments must survive the hop from call time to commit time. */
    @Test
    void argumentsSurviveTheDeferral() {
        List<String> seen = new ArrayList<>();
        TransactionAwareMailer deferred = new TransactionAwareMailer(new Mailer() {
            @Override public void send(String to, String subject, String body) {
                seen.add(to + "|" + subject + "|" + body);
            }
            @Override public void sendHtml(String to, String subject, String html) {
                seen.add(to + "|" + subject + "|" + html);
            }
        });

        TransactionSynchronizationManager.initSynchronization();
        deferred.send("who@example.com", "subject", "body");
        assertTrue(seen.isEmpty());

        commit();
        assertEquals(List.of("who@example.com|subject|body"), seen);
    }
}
