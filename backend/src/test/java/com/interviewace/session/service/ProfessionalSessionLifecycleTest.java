package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.attendance.AttendanceService;
import com.interviewace.attendance.SessionAttendanceRepository;
import com.interviewace.attendance.domain.SessionAttendance;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.payment.dto.EarningsDto;
import com.interviewace.payment.service.PaymentService;
import com.interviewace.settlement.SettlementRepository;
import com.interviewace.settlement.domain.Settlement;
import com.interviewace.settlement.domain.SettlementStatus;
import com.interviewace.settlement.service.SettlementService;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.*;

/**
 * End-to-end verification of the Professional Interview session lifecycle and
 * its money side-effects, exercised through the REAL production paths:
 * AttendanceService.join (room entry), SessionService.endStaleSessions (the
 * scheduled auto-close sweeper), SettlementService (settlement/refund) and
 * PaymentService.earnings (the professional dashboard's number).
 *
 * These lock in the fix for the reported bugs: a genuinely-conducted session no
 * longer ends up "Expired — never started" with a wrongful refund and zero
 * earnings, while genuine no-shows / no-joins still refund correctly.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:prosessionlifecycle;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class ProfessionalSessionLifecycleTest {

    @Autowired SessionService sessionService;
    @Autowired AttendanceService attendanceService;
    @Autowired PaymentService paymentService;
    @Autowired UserRepository users;
    @Autowired MockSessionRepository sessions;
    @Autowired PaymentRepository payments;
    @Autowired SessionAttendanceRepository attendance;
    @Autowired SettlementRepository settlements;

    private static final long RATE_PAISE = 50_000L; // ₹500
    private static final int DURATION = 30;         // minutes

    // ── helpers ──────────────────────────────────────────────────────────────
    private User addUser(String email, Role role) {
        User u = new User();
        u.setEmail(email);
        u.setName(role == Role.PROFESSIONAL ? "Pro " + email : "Dev " + email);
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    private MockSession proSession(User dev, User pro, SessionStatus status,
                                   Instant scheduledAt, Instant startedAt) {
        MockSession s = new MockSession();
        s.setSessionType(SessionType.PROFESSIONAL);
        s.setDeveloper(dev);
        s.setProfessional(pro);
        s.setDomain("Backend");
        s.setDurationMin(DURATION);
        s.setStatus(status);
        s.setScheduledAt(scheduledAt);
        s.setStartedAt(startedAt);
        return sessions.save(s);
    }

    private void paySuccess(MockSession s, User dev, User pro) {
        Payment p = new Payment();
        p.setSessionId(s.getId());
        p.setPayerId(dev.getId());
        p.setPayeeId(pro.getId());
        p.setAmountPaise(RATE_PAISE);
        p.setStatus(PaymentStatus.SUCCESS);
        payments.save(p);
    }

    private void attended(MockSession s, User u, Instant from, Instant to) {
        SessionAttendance a = new SessionAttendance(s.getId(), u.getId(), from);
        a.setLastSeenAt(to);
        a.setLeftAt(to);
        attendance.save(a);
    }

    // ── 1. The core fix: entering the room starts the session ────────────────
    @Test
    void joiningTheRoom_startsAScheduledProfessionalSession() {
        User dev = addUser("l1-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l1-pro@test.local", Role.PROFESSIONAL);
        MockSession s = proSession(dev, pro, SessionStatus.SCHEDULED, Instant.now(), null);
        paySuccess(s, dev, pro);

        attendanceService.join(dev.getId(), s.getId());

        MockSession after = sessions.findById(s.getId()).orElseThrow();
        assertEquals(SessionStatus.IN_PROGRESS, after.getStatus(),
            "entering the room must flip SCHEDULED → IN_PROGRESS");
        assertNotNull(after.getStartedAt(), "startedAt must be stamped on join");
    }

    // ── 2. Conducted session → COMPLETED, settlement, NO refund, earnings ────
    @Test
    void conductedSession_completes_createsSettlement_noRefund_updatesEarnings() {
        User dev = addUser("l2-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l2-pro@test.local", Role.PROFESSIONAL);
        Instant now = Instant.now();
        // Started long enough ago that the sweeper (duration + 5 grace) closes it.
        Instant started = now.minus(DURATION + SessionService.JOIN_GRACE_MIN + 5, ChronoUnit.MINUTES);
        MockSession s = proSession(dev, pro, SessionStatus.IN_PROGRESS, started, started);
        paySuccess(s, dev, pro);
        // Both attended the full booked duration.
        Instant end = started.plus(DURATION, ChronoUnit.MINUTES);
        attended(s, dev, started, end);
        attended(s, pro, started, end);

        sessionService.endStaleSessions(); // the real production auto-close path

        MockSession after = sessions.findById(s.getId()).orElseThrow();
        assertEquals(SessionStatus.COMPLETED, after.getStatus(),
            "a conducted session must auto-complete, not be abandoned");

        Settlement st = settlements.findBySessionId(s.getId())
            .orElseThrow(() -> new AssertionError("a settlement must be created on completion"));
        assertNotEquals(SettlementStatus.NOT_ELIGIBLE, st.getStatus(),
            "a fully-attended session is payable, never NOT_ELIGIBLE");
        assertTrue(SettlementService.EARNED.contains(st.getStatus()),
            "settlement must count as earnings, was " + st.getStatus());

        Payment p = payments.findBySessionId(s.getId()).orElseThrow();
        assertEquals(PaymentStatus.SUCCESS, p.getStatus(),
            "a completed session must NOT enter the refund flow");

        EarningsDto earnings = paymentService.earnings(pro.getId());
        assertTrue(earnings.totalEarnedPaise() > 0, "professional earnings must update");
        assertEquals(1, earnings.totalSessions(), "one eligible settlement expected");
    }

    // ── 3. Professional no-show → NOT_ELIGIBLE + refund, no earnings ─────────
    @Test
    void professionalNoShow_marksNotEligible_refundsDeveloper_noEarnings() {
        User dev = addUser("l3-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l3-pro@test.local", Role.PROFESSIONAL);
        Instant now = Instant.now();
        Instant started = now.minus(DURATION + SessionService.JOIN_GRACE_MIN + 5, ChronoUnit.MINUTES);
        MockSession s = proSession(dev, pro, SessionStatus.IN_PROGRESS, started, started);
        paySuccess(s, dev, pro);
        // Only the developer attended; the professional never joined.
        attended(s, dev, started, started.plus(DURATION, ChronoUnit.MINUTES));

        sessionService.endStaleSessions();

        Settlement st = settlements.findBySessionId(s.getId()).orElseThrow();
        assertEquals(SettlementStatus.NOT_ELIGIBLE, st.getStatus(),
            "professional no-show is not payable");
        Payment p = payments.findBySessionId(s.getId()).orElseThrow();
        assertEquals(PaymentStatus.REFUND_PENDING, p.getStatus(),
            "professional no-show must refund the developer");
        assertEquals(0L, paymentService.earnings(pro.getId()).totalEarnedPaise(),
            "a no-show earns nothing");
    }

    // ── 4. Nobody joined before the window closed → expired, NO refund ───────
    @Test
    void nobodyJoined_pastWindow_isAbandonedWithoutRefund() {
        User dev = addUser("l4-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l4-pro@test.local", Role.PROFESSIONAL);
        Instant now = Instant.now();
        // Scheduled well past its join window (duration + 5 grace) with no attendance.
        Instant scheduled = now.minus(DURATION + SessionService.JOIN_GRACE_MIN + 10, ChronoUnit.MINUTES);
        MockSession s = proSession(dev, pro, SessionStatus.SCHEDULED, scheduled, null);
        paySuccess(s, dev, pro);

        sessionService.endStaleSessions();

        MockSession after = sessions.findById(s.getId()).orElseThrow();
        assertEquals(SessionStatus.ABANDONED, after.getStatus(),
            "a session nobody joined is abandoned (expired)");
        Payment p = payments.findBySessionId(s.getId()).orElseThrow();
        assertEquals(PaymentStatus.SUCCESS, p.getStatus(),
            "an expired session (candidate never joined) is NOT refunded per the booking terms");
    }

    // ── 5. Cancellation ≥ 1 hour before start → 100% refund ──────────────────
    @Test
    void cancel_atLeastOneHourBeforeStart_refundsInFull() {
        User dev = addUser("l5-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l5-pro@test.local", Role.PROFESSIONAL);
        Instant scheduled = Instant.now().plus(2, ChronoUnit.HOURS); // well over 1h away
        MockSession s = proSession(dev, pro, SessionStatus.SCHEDULED, scheduled, null);
        paySuccess(s, dev, pro);

        sessionService.cancel(dev.getId(), s.getId());

        assertEquals(SessionStatus.CANCELLED, sessions.findById(s.getId()).orElseThrow().getStatus());
        assertEquals(PaymentStatus.REFUND_PENDING, payments.findBySessionId(s.getId()).orElseThrow().getStatus(),
            "cancelling at least 1 hour before start refunds in full");
    }

    // ── 6. Cancellation < 1 hour before start → no refund ────────────────────
    @Test
    void cancel_lessThanOneHourBeforeStart_forfeitsPayment() {
        User dev = addUser("l6-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l6-pro@test.local", Role.PROFESSIONAL);
        Instant scheduled = Instant.now().plus(30, ChronoUnit.MINUTES); // under 1h away
        MockSession s = proSession(dev, pro, SessionStatus.SCHEDULED, scheduled, null);
        paySuccess(s, dev, pro);

        sessionService.cancel(dev.getId(), s.getId());

        assertEquals(SessionStatus.CANCELLED, sessions.findById(s.getId()).orElseThrow().getStatus());
        assertEquals(PaymentStatus.SUCCESS, payments.findBySessionId(s.getId()).orElseThrow().getStatus(),
            "cancelling less than 1 hour before start forfeits the payment (no refund)");
    }

    // ── 7. Developer no-show but professional attended → no refund, pro payable
    @Test
    void developerNoShow_professionalAttended_noRefund_professionalPayable() {
        User dev = addUser("l7-dev@test.local", Role.DEVELOPER);
        User pro = addUser("l7-pro@test.local", Role.PROFESSIONAL);
        Instant now = Instant.now();
        Instant started = now.minus(DURATION + SessionService.JOIN_GRACE_MIN + 5, ChronoUnit.MINUTES);
        MockSession s = proSession(dev, pro, SessionStatus.IN_PROGRESS, started, started);
        paySuccess(s, dev, pro);
        // Only the professional attended; the developer never joined.
        attended(s, pro, started, started.plus(DURATION, ChronoUnit.MINUTES));

        sessionService.endStaleSessions();

        Settlement st = settlements.findBySessionId(s.getId()).orElseThrow();
        assertNotEquals(SettlementStatus.NOT_ELIGIBLE, st.getStatus(),
            "developer no-show is not a professional no-show — no refund is due");
        Payment p = payments.findBySessionId(s.getId()).orElseThrow();
        assertEquals(PaymentStatus.SUCCESS, p.getStatus(),
            "a developer no-show forfeits the payment — no refund");
    }
}
