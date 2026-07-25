package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.mail.Mailer;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.payment.dto.VerifyPaymentRequest;
import com.interviewace.payment.service.PaymentService;
import com.interviewace.payment.service.RazorpayClient;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Booking-related email behaviour: the 10-minute reminder is sent only for paid
 * scheduled sessions and never twice, and the booking-confirmation email is sent
 * exactly once even when payment verification runs again (idempotency).
 * Mailer + RazorpayClient are mocked so we can assert on send calls without SMTP.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:bookingnotif;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class BookingNotificationsTest {

    @MockBean Mailer mailer;
    @MockBean RazorpayClient razorpay;

    @Autowired SessionReminderService reminders;
    @Autowired PaymentService paymentService;
    @Autowired UserRepository users;
    @Autowired MockSessionRepository sessions;
    @Autowired PaymentRepository payments;

    private User user(Role role) {
        User u = new User();
        u.setEmail(role + "-" + UUID.randomUUID() + "@test.local");
        u.setName(role.toString());
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    private MockSession proSession(User dev, User pro, Instant scheduledAt) {
        MockSession s = new MockSession();
        s.setSessionType(SessionType.PROFESSIONAL);
        s.setDeveloper(dev);
        s.setProfessional(pro);
        s.setDomain("Backend");
        s.setDurationMin(30);
        s.setStatus(SessionStatus.SCHEDULED);
        s.setScheduledAt(scheduledAt);
        s.setRoomCode("rm-" + UUID.randomUUID());
        return sessions.save(s);
    }

    private Payment pay(MockSession s, User dev, User pro, PaymentStatus status, String orderId) {
        Payment p = new Payment();
        p.setSessionId(s.getId());
        p.setPayerId(dev.getId());
        p.setPayeeId(pro.getId());
        p.setAmountPaise(50_000L);
        p.setStatus(status);
        p.setRazorpayOrderId(orderId);
        return payments.save(p);
    }

    // ── Reminder: paid + scheduled → sent once, then deduped ─────────────────
    @Test
    void reminder_sentOnceForPaidScheduledSession_thenNeverAgain() {
        User dev = user(Role.DEVELOPER);
        User pro = user(Role.PROFESSIONAL);
        MockSession s = proSession(dev, pro, Instant.now().plus(5, ChronoUnit.MINUTES)); // inside 10-min window
        pay(s, dev, pro, PaymentStatus.SUCCESS, "order_a");

        reminders.sendDueReminders();

        verify(mailer, atLeastOnce()).sendHtml(eq(dev.getEmail()), anyString(), anyString());
        assertTrue(sessions.findById(s.getId()).orElseThrow().isReminderSent(), "reminderSent must be set");

        // Second sweep: already reminded → the query excludes it → no more mail.
        clearInvocations(mailer);
        reminders.sendDueReminders();
        verify(mailer, never()).sendHtml(anyString(), anyString(), anyString());
    }

    // ── Reminder: unpaid session → never reminded, not marked ────────────────
    @Test
    void reminder_notSentForUnpaidSession() {
        User dev = user(Role.DEVELOPER);
        User pro = user(Role.PROFESSIONAL);
        MockSession s = proSession(dev, pro, Instant.now().plus(5, ChronoUnit.MINUTES));
        pay(s, dev, pro, PaymentStatus.PENDING, "order_b"); // not paid

        reminders.sendDueReminders();

        verify(mailer, never()).sendHtml(anyString(), anyString(), anyString());
        assertFalse(sessions.findById(s.getId()).orElseThrow().isReminderSent(),
            "an unpaid session must stay eligible (reminderSent = false)");
    }

    // ── Confirmation email: sent once even if verify runs twice ──────────────
    @Test
    void bookingConfirmation_sentExactlyOnce_onRepeatedVerify() {
        User dev = user(Role.DEVELOPER);
        User pro = user(Role.PROFESSIONAL);
        MockSession s = proSession(dev, pro, Instant.now().plus(2, ChronoUnit.HOURS));
        Payment p = pay(s, dev, pro, PaymentStatus.PENDING, "order_c");
        when(razorpay.verifyPaymentSignature(anyString(), anyString(), anyString())).thenReturn(true);

        VerifyPaymentRequest req = new VerifyPaymentRequest("order_c", "pay_c", "sig_c");
        paymentService.verify(dev.getId(), p.getId(), req);
        paymentService.verify(dev.getId(), p.getId(), req); // repeat — must NOT re-email

        verify(mailer, times(1)).sendHtml(eq(dev.getEmail()), anyString(), anyString());
        Payment done = payments.findById(p.getId()).orElseThrow();
        assertEquals(PaymentStatus.SUCCESS, done.getStatus());
        assertNotNull(done.getPaidAt(), "the exact success time (paid_at) must be captured on verify");
    }
}
