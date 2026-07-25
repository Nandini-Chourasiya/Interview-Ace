package com.interviewace.settlement;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.audit.AuditLogRepository;
import com.interviewace.common.ApiException;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.settlement.domain.PayoutMethod;
import com.interviewace.settlement.domain.Settlement;
import com.interviewace.settlement.domain.SettlementStatus;
import com.interviewace.settlement.service.SettlementService;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Professional payouts stay manual by design, so the record an admin leaves
 * behind is the only trace a payout ever happened. Every payout must therefore
 * name its rail and land in the audit trail.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:payouttrace;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class PayoutTraceabilityTest {

    @Autowired SettlementService settlementService;
    @Autowired SettlementRepository settlements;
    @Autowired PaymentRepository payments;
    @Autowired MockSessionRepository sessions;
    @Autowired UserRepository users;
    @Autowired ProfessionalProfileRepository proProfiles;
    @Autowired AuditLogRepository auditLog;

    private User addUser(String tag, Role role) {
        User u = new User();
        u.setEmail(tag + "-" + UUID.randomUUID() + "@test.local");
        u.setName(tag);
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    /** An approved settlement with verified payout details, ready to be paid. */
    private Settlement approvedSettlement() {
        User dev = addUser("Dev", Role.DEVELOPER);
        User pro = addUser("Pro", Role.PROFESSIONAL);

        ProfessionalProfile pp = new ProfessionalProfile();
        pp.setUserId(pro.getId());
        pp.setHourlyRatePaise(100_000);
        pp.setUpiId("pro@okhdfc");
        pp.setPreferredPayoutMethod("UPI");
        pp.setPayoutVerified(true);   // markPaid refuses unverified payout details
        proProfiles.save(pp);

        MockSession s = new MockSession();
        s.setSessionType(SessionType.PROFESSIONAL);
        s.setDeveloper(dev);
        s.setProfessional(pro);
        s.setDomain("Backend");
        s.setDurationMin(30);
        s.setScheduledAt(Instant.now().minusSeconds(3600));
        s.setStatus(SessionStatus.COMPLETED);
        s.setRoomCode("rm-" + UUID.randomUUID());
        s = sessions.save(s);

        Payment p = new Payment();
        p.setSessionId(s.getId());
        p.setPayerId(dev.getId());
        p.setPayeeId(pro.getId());
        p.setAmountPaise(50_000L);
        p.setStatus(PaymentStatus.SUCCESS);
        p = payments.save(p);

        Settlement st = new Settlement();
        st.setSessionId(s.getId());
        st.setPaymentId(p.getId());
        st.setProfessionalId(pro.getId());
        st.setDeveloperId(dev.getId());
        st.setGrossPaise(50_000L);
        st.setCommissionPct(new BigDecimal("8.50"));
        st.setCommissionPaise(4_250L);
        st.setNetPaise(45_750L);
        st.setStatus(SettlementStatus.APPROVED);
        return settlements.save(st);
    }

    @Test
    void markingAPayoutPaid_recordsTheMethodAndWritesAnAuditEntry() {
        Settlement st = approvedSettlement();

        settlementService.markPaid(st.getId(), "401234567890", "NEFT", "monthly batch");

        Settlement saved = settlements.findById(st.getId()).orElseThrow();
        assertEquals(SettlementStatus.PAID, saved.getStatus());
        assertEquals(PayoutMethod.NEFT, saved.getPayoutMethod(), "the rail must be recorded");
        assertEquals("401234567890", saved.getUtr());
        assertNotNull(saved.getPaidAt());

        var entry = auditLog.findAll().stream()
            .filter(a -> "SETTLEMENT_PAID".equals(a.getAction()))
            .findFirst()
            .orElseThrow(() -> new AssertionError("the payout must be audited"));
        assertEquals("settlement", entry.getTargetType());
        assertEquals(st.getId(), entry.getTargetId());
        // The detail has to stand on its own — a reviewer reading only the audit
        // trail should see who was paid, how much, over which rail, and against
        // which reference.
        assertTrue(entry.getDetail().contains("NEFT"), entry.getDetail());
        assertTrue(entry.getDetail().contains("401234567890"), entry.getDetail());
        // Exact, not rounded — an audit entry must agree with the amount that
        // actually left the account (₹457.50, never ₹458).
        assertTrue(entry.getDetail().contains("457.50"), "exact net amount: " + entry.getDetail());
        assertTrue(entry.getDetail().contains(String.valueOf(saved.getProfessionalId())), entry.getDetail());
    }

    @Test
    void everyPayoutMethodIsAccepted() {
        for (PayoutMethod m : PayoutMethod.values()) {
            Settlement st = approvedSettlement();
            settlementService.markPaid(st.getId(), "utr-" + m.name() + "-" + UUID.randomUUID(), m.name(), null);
            assertEquals(m, settlements.findById(st.getId()).orElseThrow().getPayoutMethod());
        }
    }

    @Test
    void payoutMethodIsRequired() {
        Settlement st = approvedSettlement();
        ApiException e = assertThrows(ApiException.class,
            () -> settlementService.markPaid(st.getId(), "401234567890", null, null));
        assertTrue(e.getMessage().toLowerCase().contains("payout method"), e.getMessage());

        assertThrows(ApiException.class,
            () -> settlementService.markPaid(st.getId(), "401234567890", "   ", null));
    }

    @Test
    void unknownPayoutMethodIsRejected() {
        Settlement st = approvedSettlement();
        ApiException e = assertThrows(ApiException.class,
            () -> settlementService.markPaid(st.getId(), "401234567890", "CRYPTO", null));
        assertTrue(e.getMessage().contains("Unknown payout method"), e.getMessage());
        // Nothing may be persisted from a rejected attempt.
        assertEquals(SettlementStatus.APPROVED, settlements.findById(st.getId()).orElseThrow().getStatus());
    }

    @Test
    void utrIsStillRequired() {
        Settlement st = approvedSettlement();
        assertThrows(ApiException.class, () -> settlementService.markPaid(st.getId(), "  ", "UPI", null));
    }

    @Test
    void aFailedPayoutWritesNoAuditEntry() {
        Settlement st = approvedSettlement();
        long before = auditLog.findAll().stream().filter(a -> "SETTLEMENT_PAID".equals(a.getAction())).count();

        assertThrows(ApiException.class, () -> settlementService.markPaid(st.getId(), "401234567890", "CRYPTO", null));

        long after = auditLog.findAll().stream().filter(a -> "SETTLEMENT_PAID".equals(a.getAction())).count();
        assertEquals(before, after, "an audit entry must never describe a payout that did not happen");
    }
}
