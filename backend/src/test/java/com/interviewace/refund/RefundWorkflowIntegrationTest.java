package com.interviewace.refund;

import com.interviewace.common.ApiException;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.payment.domain.RefundReasonCode;
import com.interviewace.payment.domain.RefundState;
import com.interviewace.payment.service.PaymentService;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsUpdateDto;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The automatic refund workflow: approval, provider processing, webhook
 * confirmation as the source of truth, duplicate-refund protection, and the
 * manual fallback that only engages when an automatic refund actually fails.
 *
 * <p>Razorpay is unconfigured in tests, so {@code RazorpayClient} runs in mock
 * mode and returns an accepted-but-unconfirmed refund — exactly the shape the
 * real API returns, which is what lets these tests exercise the "API succeeded,
 * webhook still pending" window.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:refundworkflow;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class RefundWorkflowIntegrationTest {

    @Autowired RefundProcessingService refunds;
    @Autowired PaymentService paymentService;
    @Autowired RefundDetailsService refundDetails;
    @Autowired PaymentRepository payments;
    @Autowired UserRepository users;
    @Autowired RefundHistoryRepository refundHistory;
    @Autowired com.interviewace.audit.AuditLogRepository auditLog;

    private User addUser(String tag, Role role) {
        User u = new User();
        u.setEmail(tag + "-" + UUID.randomUUID() + "@test.local");
        u.setName(tag);
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    /** A captured payment ready to be refunded. */
    private Payment capturedPayment() {
        User dev = addUser("Candidate", Role.DEVELOPER);
        User pro = addUser("Professional", Role.PROFESSIONAL);
        Payment p = new Payment();
        p.setPayerId(dev.getId());
        p.setPayeeId(pro.getId());
        p.setAmountPaise(50_000L);
        p.setStatus(PaymentStatus.SUCCESS);
        p.setRazorpayPaymentId("pay_" + UUID.randomUUID());
        p.setRazorpayOrderId("order_" + UUID.randomUUID());
        return payments.save(p);
    }

    private Payment reload(Long id) {
        return payments.findById(id).orElseThrow();
    }

    private boolean hasAudit(String action) {
        return auditLog.findAll().stream().anyMatch(a -> action.equals(a.getAction()));
    }

    private boolean hasHistory(Long paymentId, String status) {
        return refundHistory.findByPaymentIdOrderByCreatedAtAsc(paymentId).stream()
            .anyMatch(h -> h.getStatus().name().equals(status));
    }

    // ── happy path: approve → process → webhook confirms ─────────────────────

    @Test
    void automaticRefund_isOnlyCompletedByTheWebhook_notTheApiResponse() {
        Payment p = capturedPayment();

        refunds.approve(p.getId(), RefundReasonCode.PROFESSIONAL_NO_SHOW, null, false);
        assertEquals(RefundState.APPROVED, reload(p.getId()).effectiveRefundState());
        assertEquals(PaymentStatus.REFUND_PENDING, reload(p.getId()).getStatus());

        Payment processed = refunds.processAutomatic(p.getId());

        // The API accepted it — but that is NOT completion. This is the whole
        // point of treating the webhook as the source of truth.
        assertEquals(RefundState.PROCESSING, processed.effectiveRefundState());
        assertNotEquals(PaymentStatus.REFUNDED, processed.getStatus(),
            "an accepted refund request must not mark the payment refunded");
        assertNotNull(processed.getRazorpayRefundId(), "provider refund id is stored for reconciliation");
        assertNotNull(processed.getRefundInitiatedAt());
        assertTrue(hasHistory(p.getId(), "PROCESSING"));
        assertTrue(hasAudit("REFUND_PROCESSING"));

        // Now the provider confirms.
        refunds.onProviderRefundProcessed(processed.getRazorpayPaymentId(), processed.getRazorpayRefundId());

        Payment done = reload(p.getId());
        assertEquals(RefundState.COMPLETED, done.effectiveRefundState());
        assertEquals(PaymentStatus.REFUNDED, done.getStatus());
        assertNotNull(done.getRefundCompletedAt());
        assertTrue(hasHistory(p.getId(), "COMPLETED"));
        assertTrue(hasAudit("REFUND_COMPLETED"));
    }

    // ── duplicate refund protection ──────────────────────────────────────────

    @Test
    void processing_twice_isRejected_soNoPaymentIsRefundedTwice() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.SERVICE_NOT_DELIVERED, null, false);
        refunds.processAutomatic(p.getId());

        ApiException e = assertThrows(ApiException.class, () -> refunds.processAutomatic(p.getId()));
        assertTrue(e.getMessage().toLowerCase().contains("already"),
            "second attempt must be refused: " + e.getMessage());
    }

    @Test
    void manualCompletion_isBlockedWhileTheProviderRefundIsInFlight() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.DUPLICATE_PAYMENT, null, false);
        refunds.processAutomatic(p.getId());

        // Paying by hand now would refund the candidate twice — once by the
        // provider, once by the admin.
        ApiException e = assertThrows(ApiException.class,
            () -> refunds.completeManual(p.getId(), "UPI", "utr-1", null));
        assertTrue(e.getMessage().contains("twice") || e.getMessage().contains("provider"),
            "must explain the double-refund risk: " + e.getMessage());
        assertEquals(RefundState.PROCESSING, reload(p.getId()).effectiveRefundState());
    }

    @Test
    void completedRefund_cannotBeProcessedOrRejectedAgain() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.GOODWILL, null, false);
        refunds.completeManual(p.getId(), "NEFT", "utr-9", "settled by hand");
        assertEquals(RefundState.COMPLETED, reload(p.getId()).effectiveRefundState());

        assertThrows(ApiException.class, () -> refunds.processAutomatic(p.getId()));
        assertThrows(ApiException.class, () -> refunds.reject(p.getId(), "changed my mind"));
        assertThrows(ApiException.class, () -> refunds.completeManual(p.getId(), "UPI", "utr-10", null));
    }

    // ── failure → manual fallback ────────────────────────────────────────────

    @Test
    void failedRefund_asksTheCandidateForDetails_andBecomesActionableWhenTheySubmit() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.PROFESSIONAL_NO_SHOW, null, false);
        Payment processing = refunds.processAutomatic(p.getId());

        refunds.onProviderRefundFailed(processing.getRazorpayPaymentId(),
            processing.getRazorpayRefundId(), "The card is no longer active");

        Payment failed = reload(p.getId());
        assertEquals(RefundState.AWAITING_CANDIDATE_DETAILS, failed.effectiveRefundState());
        assertEquals(PaymentStatus.REFUND_PENDING, failed.getStatus(),
            "a failed refund is still owed — it must not fall back to SUCCESS");
        assertEquals("The card is no longer active", failed.getRefundFailureReason());
        assertTrue(hasHistory(p.getId(), "FAILED"));
        assertTrue(hasHistory(p.getId(), "AWAITING_DETAILS"));
        assertTrue(hasAudit("REFUND_FAILED"));

        // The candidate sees that they must act.
        var mine = refunds.myRefunds(failed.getPayerId());
        assertTrue(mine.required());
        assertTrue(mine.refunds().get(0).actionRequired());

        // Submitting a destination releases it for the admin.
        refundDetails.updateMy(failed.getPayerId(),
            new RefundDetailsUpdateDto("UPI", "candidate@okhdfc", null, null, null, null));

        assertEquals(RefundState.MANUAL_PENDING, reload(p.getId()).effectiveRefundState());
        assertTrue(hasHistory(p.getId(), "DETAILS_SUBMITTED"));
        assertTrue(hasAudit("REFUND_DETAILS_SUBMITTED"));
        assertFalse(refunds.myRefunds(failed.getPayerId()).required(),
            "nothing further is required of the candidate once details are in");

        // And the admin can now settle it by hand.
        refunds.completeManual(p.getId(), "UPI", "utr-123", "sent via UPI");
        assertEquals(RefundState.COMPLETED, reload(p.getId()).effectiveRefundState());
        assertEquals(PaymentStatus.REFUNDED, reload(p.getId()).getStatus());
    }

    @Test
    void failedRefund_skipsAskingWhenTheCandidateAlreadyHasADestination() {
        Payment p = capturedPayment();
        refundDetails.updateMy(p.getPayerId(),
            new RefundDetailsUpdateDto("UPI", "already@okaxis", null, null, null, null));

        refunds.approve(p.getId(), RefundReasonCode.TECHNICAL_FAILURE, null, false);
        Payment processing = refunds.processAutomatic(p.getId());
        refunds.onProviderRefundFailed(processing.getRazorpayPaymentId(),
            processing.getRazorpayRefundId(), "Bank rejected the credit");

        assertEquals(RefundState.MANUAL_PENDING, reload(p.getId()).effectiveRefundState(),
            "no point asking for details we already hold");
    }

    @Test
    void paymentWithoutAProviderPaymentId_fallsBackToManualInsteadOfFailingLoudly() {
        Payment p = capturedPayment();
        p.setRazorpayPaymentId(null);
        payments.save(p);

        refunds.approve(p.getId(), RefundReasonCode.SESSION_CANCELLED, null, false);
        Payment result = refunds.processAutomatic(p.getId());

        assertEquals(RefundState.AWAITING_CANDIDATE_DETAILS, result.effectiveRefundState());
        assertNotNull(result.getRefundFailureReason());
    }

    // ── structured reasons + notes ───────────────────────────────────────────

    @Test
    void structuredReasonAndNotes_arePersistedOnThePaymentAndInHistory() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.DISPUTE_RESOLVED, "Ticket #4471 resolved in the candidate's favour", false);

        Payment saved = reload(p.getId());
        assertEquals(RefundReasonCode.DISPUTE_RESOLVED, saved.getRefundReasonCode());
        assertEquals("Ticket #4471 resolved in the candidate's favour", saved.getRefundNotes());

        var row = refundHistory.findByPaymentIdOrderByCreatedAtAsc(p.getId()).get(0);
        assertEquals("DISPUTE_RESOLVED", row.getReasonCode());
        assertTrue(row.getReason().contains("Ticket #4471"));
    }

    @Test
    void otherReason_requiresNotes() {
        Payment p = capturedPayment();
        assertThrows(ApiException.class,
            () -> refunds.approve(p.getId(), RefundReasonCode.OTHER, "   ", false));
    }

    // ── rejection ────────────────────────────────────────────────────────────

    @Test
    void rejectingAnApprovedRefund_returnsThePaymentToSuccess() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.GOODWILL, "on review", false);
        refunds.reject(p.getId(), "Interview was in fact conducted");

        Payment saved = reload(p.getId());
        assertEquals(PaymentStatus.SUCCESS, saved.getStatus());
        assertEquals(RefundState.NONE, saved.effectiveRefundState());
        assertTrue(hasHistory(p.getId(), "REJECTED"));
    }

    // ── webhook robustness ───────────────────────────────────────────────────

    @Test
    void repeatedProcessedWebhook_isIdempotent() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.PROFESSIONAL_NO_SHOW, null, false);
        Payment processing = refunds.processAutomatic(p.getId());

        refunds.onProviderRefundProcessed(processing.getRazorpayPaymentId(), processing.getRazorpayRefundId());
        refunds.onProviderRefundProcessed(processing.getRazorpayPaymentId(), processing.getRazorpayRefundId());

        assertEquals(RefundState.COMPLETED, reload(p.getId()).effectiveRefundState());
        long completions = refundHistory.findByPaymentIdOrderByCreatedAtAsc(p.getId()).stream()
            .filter(h -> h.getStatus().name().equals("COMPLETED")).count();
        assertEquals(1, completions, "a retried webhook must not double-record the completion");
    }

    @Test
    void lateFailedWebhook_cannotUndoACompletedRefund() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.PROFESSIONAL_NO_SHOW, null, false);
        Payment processing = refunds.processAutomatic(p.getId());
        refunds.onProviderRefundProcessed(processing.getRazorpayPaymentId(), processing.getRazorpayRefundId());

        refunds.onProviderRefundFailed(processing.getRazorpayPaymentId(),
            processing.getRazorpayRefundId(), "out-of-order retry");

        assertEquals(RefundState.COMPLETED, reload(p.getId()).effectiveRefundState());
        assertEquals(PaymentStatus.REFUNDED, reload(p.getId()).getStatus());
    }

    @Test
    void providerInitiatedRefund_raisedOutsideTheConsole_isAdopted() {
        Payment p = capturedPayment();
        refunds.onProviderRefundCreated(p.getRazorpayPaymentId(), "rfnd_external_1");

        Payment saved = reload(p.getId());
        assertEquals(RefundState.PROCESSING, saved.effectiveRefundState());
        assertEquals("rfnd_external_1", saved.getRazorpayRefundId());
    }

    // ── legacy rows written by settlement / cancellation ─────────────────────

    @Test
    void refundPendingRowWithNoRefundState_isTreatedAsApproved() {
        Payment p = capturedPayment();
        // Exactly what SettlementService.onPaidSessionCancelled writes today.
        p.setStatus(PaymentStatus.REFUND_PENDING);
        payments.save(p);

        assertEquals(RefundState.APPROVED, reload(p.getId()).effectiveRefundState());
        // …and it flows into the new workflow without any migration of its own.
        Payment processed = refunds.processAutomatic(p.getId());
        assertEquals(RefundState.PROCESSING, processed.effectiveRefundState());
    }

    // ── candidate view leaks nothing ─────────────────────────────────────────

    @Test
    void candidateRefundView_exposesNoProviderIdentifiers() {
        Payment p = capturedPayment();
        refunds.approve(p.getId(), RefundReasonCode.PROFESSIONAL_NO_SHOW, "internal note", false);
        refunds.processAutomatic(p.getId());

        var mine = refunds.myRefunds(reload(p.getId()).getPayerId());
        var dto = mine.refunds().get(0);
        assertEquals("IA-REF-" + p.getId(), dto.reference());
        assertFalse(dto.statusLabel().toLowerCase().contains("razorpay"));
        assertNull(dto.failureReason(), "nothing failed, so nothing to explain");
    }
}
