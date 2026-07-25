package com.interviewace.admin.payments;

import com.interviewace.admin.payments.AdminPaymentDtos.PaymentDetail;
import com.interviewace.admin.payments.AdminPaymentDtos.PaymentRow;
import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.attendance.SessionAttendanceRepository;
import com.interviewace.attendance.domain.SessionAttendance;
import com.interviewace.audit.AuditLog;
import com.interviewace.audit.AuditLogRepository;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.payment.domain.RefundReasonCode;
import com.interviewace.refund.RefundDetailsRepository;
import com.interviewace.refund.RefundDetailsService;
import com.interviewace.refund.RefundHistoryRepository;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsRevealDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsUpdateDto;
import com.interviewace.session.SessionRequestRepository;
import com.interviewace.session.domain.RequestStatus;
import com.interviewace.session.domain.SessionRequest;
import com.interviewace.settlement.service.SettlementService;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Admin Payments &amp; Refunds console: listing/search/filter, the detail view
 * (parties, attendance, recommendation, timeline), manual refund override/reject
 * with history + audit, and secure refund-details (encryption, masking, audited
 * reveal).
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:adminpayments;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class AdminPaymentsIntegrationTest {

    @Autowired AdminPaymentService admin;
    @Autowired com.interviewace.payment.service.PaymentService paymentService;
    @Autowired RefundDetailsService refundDetails;
    @Autowired SettlementService settlementService;
    @Autowired UserRepository users;
    @Autowired DeveloperProfileRepository devProfiles;
    @Autowired MockSessionRepository sessions;
    @Autowired PaymentRepository payments;
    @Autowired SessionRequestRepository requests;
    @Autowired SessionAttendanceRepository attendance;
    @Autowired RefundHistoryRepository refundHistory;
    @Autowired RefundDetailsRepository refundDetailsRepo;
    @Autowired AuditLogRepository auditLog;

    private User addUser(String tag, Role role) {
        User u = new User();
        u.setEmail(tag + "-" + UUID.randomUUID() + "@test.local");
        u.setName(tag);
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    /** Build a fully-conducted, paid professional session + settlement. Returns the payment. */
    private Payment scenario(User dev, User pro, int durationMin) {
        DeveloperProfile dp = new DeveloperProfile();
        dp.setUserId(dev.getId());
        dp.setPhone("9876543210");
        devProfiles.save(dp);

        SessionRequest req = new SessionRequest();
        req.setDeveloperId(dev.getId());
        req.setProfessionalId(pro.getId());
        req.setDomain("Backend");
        req.setDurationMin(durationMin);
        req.setStatus(RequestStatus.ACCEPTED);
        req.setDecidedAt(Instant.now().minus(2, ChronoUnit.DAYS));
        req = requests.save(req);

        Instant started = Instant.now().minus(durationMin + 15, ChronoUnit.MINUTES);
        Instant ended = started.plus(durationMin, ChronoUnit.MINUTES);
        MockSession s = new MockSession();
        s.setSessionType(SessionType.PROFESSIONAL);
        s.setDeveloper(dev);
        s.setProfessional(pro);
        s.setRequestId(req.getId());
        s.setDomain("Backend");
        s.setDurationMin(durationMin);
        s.setScheduledAt(started);
        s.setStartedAt(started);
        s.setEndedAt(ended);
        s.setStatus(SessionStatus.COMPLETED);
        s.setReminderSent(true);
        s.setRoomCode("rm-" + UUID.randomUUID());
        s = sessions.save(s);

        Payment p = new Payment();
        p.setSessionId(s.getId());
        p.setPayerId(dev.getId());
        p.setPayeeId(pro.getId());
        p.setAmountPaise(50_000L);
        p.setStatus(PaymentStatus.SUCCESS);
        p.setRazorpayPaymentId("pay_" + UUID.randomUUID());
        p.setRazorpayOrderId("order_" + UUID.randomUUID());
        p.setPaymentMethod("upi");
        p = payments.save(p);

        // both attended the full session
        attended(s.getId(), dev.getId(), started, ended);
        attended(s.getId(), pro.getId(), started, ended);
        settlementService.onProfessionalSessionCompleted(s.getId()); // creates settlement (fee/payout)
        return p;
    }

    private void attended(Long sessionId, Long userId, Instant from, Instant to) {
        SessionAttendance a = new SessionAttendance(sessionId, userId, from);
        a.setLastSeenAt(to);
        a.setLeftAt(to);
        attendance.save(a);
    }

    // ── list + search + filter ───────────────────────────────────────────────
    @Test
    void list_returnsProfessionalPaymentRow_withSearchAndFilters() {
        User dev = addUser("Aisha", Role.DEVELOPER);
        User pro = addUser("Rahul", Role.PROFESSIONAL);
        Payment p = scenario(dev, pro, 30);

        Page<PaymentRow> all = admin.list(null, null, null, null, null, null, "latest", PageRequest.of(0, 20));
        PaymentRow row = all.getContent().stream().filter(r -> r.paymentId().equals(p.getId())).findFirst().orElseThrow();
        assertEquals(dev.getName(), row.candidateName());
        assertEquals(pro.getName(), row.professionalName());
        assertEquals(50_000L, row.amountPaise());
        assertNotNull(row.platformFeePaise(), "platform fee comes from the settlement");
        assertNotNull(row.professionalPayoutPaise());
        assertEquals("upi", row.paymentMethod());
        assertEquals("NONE", row.refundStatus());
        assertEquals("SUCCESS", row.paymentStatus());
        assertEquals("COMPLETED", row.sessionStatus());

        // search by candidate name, filter by status
        assertTrue(admin.list("Aisha", null, null, null, null, null, "latest", PageRequest.of(0, 20))
            .getContent().stream().anyMatch(r -> r.paymentId().equals(p.getId())));
        assertTrue(admin.list(String.valueOf(p.getId()), null, null, null, null, null, "latest", PageRequest.of(0, 20))
            .getTotalElements() >= 1);
        assertTrue(admin.list(null, "SUCCESS", "NONE", "COMPLETED", null, null, "latest", PageRequest.of(0, 20))
            .getContent().stream().anyMatch(r -> r.paymentId().equals(p.getId())));
        assertFalse(admin.list(null, "REFUNDED", null, null, null, null, "latest", PageRequest.of(0, 20))
            .getContent().stream().anyMatch(r -> r.paymentId().equals(p.getId())));
    }

    // ── detail: parties, attendance, recommendation, timeline ─────────────────
    @Test
    void detail_includesParties_attendance_recommendation_timeline() {
        User dev = addUser("Neha", Role.DEVELOPER);
        User pro = addUser("Vikram", Role.PROFESSIONAL);
        Payment p = scenario(dev, pro, 30);

        PaymentDetail d = admin.detail(p.getId());
        assertEquals("9876543210", d.candidate().phone());
        assertEquals("—", d.professional().phone(), "professionals have no stored phone");
        assertNotNull(d.candidateAttendance().joinedAt());
        assertTrue(d.candidateAttendance().attendancePct() > 0);
        assertFalse(d.recommendation().eligible(), "a conducted interview is not refundable");
        assertTrue(d.timeline().stream().anyMatch(e -> e.name().equals("Payment Successful")));
        assertTrue(d.timeline().stream().anyMatch(e -> e.name().equals("Booking Request Created")));
        assertTrue(d.timeline().stream().anyMatch(e -> e.name().equals("Interview Completed")));
        assertTrue(d.timeline().stream().anyMatch(e -> e.name().equals("Candidate Joined Interview")));
    }

    // ── manual refund override + reject → history + audit ────────────────────
    @Test
    void manualRefund_thenReject_recordHistoryAndAudit() {
        User dev = addUser("Sana", Role.DEVELOPER);
        User pro = addUser("Imran", Role.PROFESSIONAL);
        Payment p = scenario(dev, pro, 30);

        admin.issueRefund(p.getId(), RefundReasonCode.TECHNICAL_FAILURE, "System failure during the interview");
        assertEquals(PaymentStatus.REFUND_PENDING, payments.findById(p.getId()).orElseThrow().getStatus());
        assertTrue(refundHistory.findByPaymentIdOrderByCreatedAtAsc(p.getId()).stream()
            .anyMatch(h -> h.getStatus().name().equals("INITIATED") && "ORIGINAL".equals(h.getMethod())));
        assertTrue(hasAudit("REFUND_APPROVED"));

        admin.rejectRefund(p.getId(), "Reviewed — not warranted");
        assertEquals(PaymentStatus.SUCCESS, payments.findById(p.getId()).orElseThrow().getStatus());
        assertTrue(refundHistory.findByPaymentIdOrderByCreatedAtAsc(p.getId()).stream()
            .anyMatch(h -> h.getStatus().name().equals("REJECTED")));
        assertTrue(hasAudit("REFUND_REJECTED"));
    }

    // ── full manual lifecycle: Issued → Pending → Completed (history + audit) ─
    @Test
    void manualRefund_fullLifecycle_isRecordedInHistoryAndAudit() {
        User dev = addUser("Dev", Role.DEVELOPER);
        User pro = addUser("Pro", Role.PROFESSIONAL);
        Payment p = scenario(dev, pro, 30);

        // Approved → payment enters Pending
        admin.issueRefund(p.getId(), RefundReasonCode.GOODWILL, "Approved after review");
        assertEquals(PaymentStatus.REFUND_PENDING, payments.findById(p.getId()).orElseThrow().getStatus());

        // Completed by hand
        paymentService.markRefunded(p.getId());
        assertEquals(PaymentStatus.REFUNDED, payments.findById(p.getId()).orElseThrow().getStatus());

        var history = refundHistory.findByPaymentIdOrderByCreatedAtAsc(p.getId());
        assertTrue(history.stream().anyMatch(h -> h.getStatus().name().equals("INITIATED")), "approval recorded");
        assertTrue(history.stream().anyMatch(h -> h.getStatus().name().equals("COMPLETED")), "completion recorded");
        assertTrue(hasAudit("REFUND_APPROVED"));
        assertTrue(hasAudit("REFUND_COMPLETED"), "completion must be audited");
    }

    // ── refund details: encrypted at rest, masked, audited reveal ────────────
    @Test
    void refundDetails_areEncryptedMaskedAndRevealIsAudited() {
        User dev = addUser("Priya", Role.DEVELOPER);

        RefundDetailsDto masked = refundDetails.updateMy(dev.getId(), new RefundDetailsUpdateDto(
            "BANK", null, "Priya Sharma", "123456789012", "HDFC0001234", "HDFC Bank"));
        assertEquals("••••••9012", masked.bankAccountMasked(), "account number must be masked");
        assertTrue(masked.configured());

        // stored ciphertext is not the plaintext
        var stored = refundDetailsRepo.findById(dev.getId()).orElseThrow();
        assertNotNull(stored.getBankAccountNumberEnc());
        assertNotEquals("123456789012", stored.getBankAccountNumberEnc());
        assertEquals("9012", stored.getBankAccountLast4());

        // audited reveal returns the real number
        RefundDetailsRevealDto full = refundDetails.adminReveal(dev.getId());
        assertEquals("123456789012", full.bankAccountNumber());
        assertTrue(hasAudit("REFUND_DETAILS_VIEWED"), "revealing full details must be audited");
    }

    private boolean hasAudit(String action) {
        return auditLog.findAll().stream().map(AuditLog::getAction).anyMatch(action::equals);
    }
}
