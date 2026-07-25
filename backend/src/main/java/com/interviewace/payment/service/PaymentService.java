package com.interviewace.payment.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.ApiException;
import com.interviewace.common.mail.EmailTemplates;
import com.interviewace.common.mail.Mailer;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.config.RazorpayProperties;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.payment.dto.EarningsDto;
import com.interviewace.payment.dto.PaymentDto;
import com.interviewace.payment.dto.PaymentIntentResponse;
import com.interviewace.payment.dto.VerifyPaymentRequest;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    /** Minutes before the scheduled start when the payment window closes. */
    public static final int PAY_DEADLINE_MIN = 5;

    /** Absolute frontend base URL for links in emails (join / My Sessions). */
    @Value("${interviewace.frontend-url:}")
    private String frontendUrl;

    private final PaymentRepository payments;
    private final MockSessionRepository sessions;
    private final ProfessionalProfileRepository proProfiles;
    private final RazorpayClient razorpay;
    private final RazorpayProperties razorpayProps;
    private final NotificationService notifications;
    private final UserRepository users;
    private final Mailer mailer;
    private final com.interviewace.settlement.SettlementRepository settlements;
    private final com.interviewace.settlement.service.SettlementService settlementService;
    private final com.interviewace.refund.RefundHistoryService refundHistory;
    private final com.interviewace.audit.AuditService audit;

    public PaymentService(PaymentRepository payments,
                          MockSessionRepository sessions,
                          ProfessionalProfileRepository proProfiles,
                          RazorpayClient razorpay,
                          RazorpayProperties razorpayProps,
                          NotificationService notifications,
                          UserRepository users,
                          Mailer mailer,
                          com.interviewace.settlement.SettlementRepository settlements,
                          com.interviewace.settlement.service.SettlementService settlementService,
                          com.interviewace.refund.RefundHistoryService refundHistory,
                          com.interviewace.audit.AuditService audit) {
        this.payments = payments;
        this.sessions = sessions;
        this.proProfiles = proProfiles;
        this.razorpay = razorpay;
        this.razorpayProps = razorpayProps;
        this.notifications = notifications;
        this.users = users;
        this.mailer = mailer;
        this.settlements = settlements;
        this.settlementService = settlementService;
        this.refundHistory = refundHistory;
        this.audit = audit;
    }

    /** Developer initiates payment for a pro session. */
    public PaymentIntentResponse createIntent(Long developerId, Long sessionId) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        if (s.getSessionType() != SessionType.PROFESSIONAL) {
            throw ApiException.badRequest("Only professional sessions are payable");
        }
        if (s.getDeveloper() == null || !s.getDeveloper().getId().equals(developerId)) {
            throw ApiException.forbidden("Not your session");
        }
        if (s.getProfessional() == null) {
            throw ApiException.badRequest("Session has no professional");
        }
        // Payments are accepted only until 5 minutes before the scheduled start —
        // after that the auto-cancel sweep reclaims the unpaid slot.
        if (s.getScheduledAt() != null
            && Instant.now().isAfter(s.getScheduledAt().minusSeconds(PAY_DEADLINE_MIN * 60L))) {
            throw ApiException.badRequest(
                "The payment window has closed — sessions must be paid at least "
                + PAY_DEADLINE_MIN + " minutes before they start");
        }

        ProfessionalProfile pro = proProfiles.findById(s.getProfessional().getId())
            .orElseThrow(() -> ApiException.notFound("Professional profile"));
        if (s.getDurationMin() == null || s.getDurationMin() <= 0) {
            throw ApiException.badRequest("Session duration missing");
        }
        long amountPaise = (long) pro.getHourlyRatePaise() * s.getDurationMin() / 60L;
        if (amountPaise <= 0) {
            throw ApiException.badRequest("Computed amount is zero");
        }

        // Re-use existing PENDING payment if present
        Payment existing = payments.findBySessionId(sessionId).orElse(null);
        if (existing != null && existing.getStatus() == PaymentStatus.SUCCESS) {
            throw ApiException.conflict("Session already paid");
        }
        Payment p = existing != null ? existing : new Payment();
        p.setSessionId(sessionId);
        p.setPayerId(developerId);
        p.setPayeeId(s.getProfessional().getId());
        p.setAmountPaise(amountPaise);
        p.setCurrency(razorpayProps.getCurrency());
        p.setStatus(PaymentStatus.PENDING);

        if (p.getId() == null) {
            p = payments.save(p);
        }
        String orderId = razorpay.createOrder(amountPaise, "session_" + sessionId);
        p.setRazorpayOrderId(orderId);
        p = payments.save(p);

        return new PaymentIntentResponse(
            p.getId(),
            orderId,
            razorpayProps.getKeyId().isBlank() ? "mock_key" : razorpayProps.getKeyId(),
            amountPaise,
            p.getCurrency(),
            razorpay.isLive()
        );
    }

    /** Verify payment signature after Razorpay JS Checkout completes. */
    public PaymentDto verify(Long developerId, Long paymentId, VerifyPaymentRequest req) {
        Payment p = payments.findById(paymentId)
            .orElseThrow(() -> ApiException.notFound("Payment"));
        if (!p.getPayerId().equals(developerId)) {
            throw ApiException.forbidden("Not your payment");
        }
        if (!p.getRazorpayOrderId().equals(req.razorpayOrderId())) {
            throw ApiException.badRequest("Order id mismatch");
        }
        boolean ok = razorpay.verifyPaymentSignature(
            req.razorpayOrderId(), req.razorpayPaymentId(), req.razorpaySignature());
        if (!ok) {
            p.setStatus(PaymentStatus.FAILED);
            payments.save(p);
            throw ApiException.badRequest("Invalid payment signature");
        }
        // Side-effects (notification + emails) fire only on the FIRST transition
        // into SUCCESS — a repeated verify (double-tap, retry) must not re-notify
        // or re-email. Mirrors the webhook's firstCapture guard.
        boolean firstSuccess = p.getStatus() != PaymentStatus.SUCCESS;
        p.setRazorpayPaymentId(req.razorpayPaymentId());
        p.setRazorpaySignature(req.razorpaySignature());
        p.setStatus(PaymentStatus.SUCCESS);
        if (firstSuccess) p.setPaidAt(Instant.now());
        Payment saved = payments.save(p);
        if (firstSuccess) {
            notifications.notify(
                saved.getPayeeId(),
                NotificationType.PAYMENT_RECEIVED,
                "Payment received",
                "₹" + (saved.getAmountPaise() / 100) + " for session #" + saved.getSessionId(),
                "/earnings"
            );
            sendBookingConfirmation(saved); // HTML confirmation → candidate (includes payment details)
            sendPayeePaymentEmail(saved);   // notify the professional
        }
        return PaymentDto.from(saved);
    }

    /** Razorpay webhook (verified before reaching this method). */
    public void handleWebhook(String event, String orderId, String paymentId, String method) {
        Optional<Payment> opt = payments.findByRazorpayOrderId(orderId);
        if (opt.isEmpty()) {
            log.warn("Webhook for unknown order {}", orderId);
            return;
        }
        Payment p = opt.get();
        switch (event) {
            case "payment.captured", "order.paid" -> {
                // Webhooks can arrive out of order — a capture confirmation must
                // never overwrite a refund decision already taken on this payment.
                if (p.getStatus() == PaymentStatus.REFUNDED || p.getStatus() == PaymentStatus.REFUND_PENDING) {
                    log.info("Ignoring capture webhook for payment {} already in {} state", p.getId(), p.getStatus());
                    return;
                }
                // Emails go out only on the actual transition into SUCCESS —
                // if client-side verify already ran (or the webhook retries),
                // both parties were already notified.
                boolean firstCapture = p.getStatus() != PaymentStatus.SUCCESS;
                p.setStatus(PaymentStatus.SUCCESS);
                p.setRazorpayPaymentId(paymentId);
                if (method != null && !method.isBlank()) p.setPaymentMethod(method);
                if (firstCapture) p.setPaidAt(Instant.now());
                payments.save(p);
                if (firstCapture) {
                    sendBookingConfirmation(p); // HTML confirmation → candidate
                    sendPayeePaymentEmail(p);   // notify the professional
                }
                // A late capture (session already over when the money arrived)
                // must not orphan the funds — reconcile now.
                reconcileLateCapture(p);
                return;
            }
            case "payment.failed" -> p.setStatus(PaymentStatus.FAILED);
            case "refund.processed" -> p.setStatus(PaymentStatus.REFUNDED);
            default -> log.info("Ignoring webhook event: {}", event);
        }
        payments.save(p);
    }

    /**
     * A capture webhook can land AFTER the session's lifecycle already moved on
     * (client-side verify never happened — network drop, closed tab). Without
     * this, the money would be captured but no settlement or refund would ever
     * exist. Reconcile based on where the session ended up:
     *  - COMPLETED             → create the settlement now (idempotent; the
     *                            usual attendance rules decide its status —
     *                            an unattended session becomes a refund)
     *  - CANCELLED / ABANDONED → the session never happened: refund flow
     *  - still scheduled/live  → nothing to do; the normal completion path
     *                            will pick the payment up
     */
    private void reconcileLateCapture(Payment p) {
        if (p.getSessionId() == null) return;
        MockSession s = sessions.findById(p.getSessionId()).orElse(null);
        if (s == null || s.getSessionType() != SessionType.PROFESSIONAL) return;
        switch (s.getStatus()) {
            case COMPLETED -> settlementService.onProfessionalSessionCompleted(s.getId());
            case CANCELLED -> {
                // Late capture on a cancelled session: refund only if the cancellation
                // was at least the refund cutoff before the scheduled start — same
                // 1-hour rule as SessionService.cancel().
                Instant cancelledAt = s.getEndedAt() != null ? s.getEndedAt() : Instant.now();
                boolean refundEligible = s.getScheduledAt() == null || !cancelledAt.isAfter(
                    s.getScheduledAt().minusSeconds(com.interviewace.session.service.SessionService.CANCEL_REFUND_CUTOFF_MIN * 60L));
                if (refundEligible) {
                    p.setStatus(PaymentStatus.REFUND_PENDING);
                    payments.save(p);
                    refundHistory.recordSystem(p.getId(), p.getPayerId(), p.getAmountPaise(),
                        "ORIGINAL", p.getRazorpayPaymentId(),
                        com.interviewace.refund.domain.RefundHistory.Status.INITIATED,
                        "Cancelled session (late-capture reconciliation) — eligible for refund");
                    notifications.notify(p.getPayerId(), NotificationType.SYSTEM, "Refund on the way",
                        "Your payment for cancelled session #" + s.getId() + " is being refunded.", "/sessions");
                } else {
                    notifications.notify(p.getPayerId(), NotificationType.SYSTEM, "Payment received",
                        "Your payment for session #" + s.getId() + " was captured. It was cancelled less than 1 hour "
                        + "before the start time, so no refund applies per the booking terms.", "/sessions");
                }
            }
            case ABANDONED -> {
                // Expired session (nobody joined within the join window) → no refund.
                notifications.notify(p.getPayerId(), NotificationType.SYSTEM, "Session expired",
                    "Your payment for session #" + s.getId() + " was captured, but the session expired — it wasn't "
                    + "joined within the valid window, so no refund applies per the booking terms.", "/sessions");
            }
            default -> { /* session still upcoming/in progress — normal flow applies */ }
        }
    }

    /**
     * HTML booking-confirmation email to the candidate once payment succeeds.
     * Includes the payment confirmation, so it replaces the old plain-text
     * "Payment confirmation" email. Never throws (mailer swallows failures).
     */
    private void sendBookingConfirmation(Payment p) {
        if (p.getSessionId() == null) return;
        MockSession s = sessions.findById(p.getSessionId()).orElse(null);
        if (s == null || s.getDeveloper() == null) return;
        var dev = s.getDeveloper();
        var pro = s.getProfessional();
        String joinUrl = (frontendUrl == null || frontendUrl.isBlank()) ? null : frontendUrl + "/sessions";
        String html = EmailTemplates.bookingConfirmation(
            dev.getName(),
            pro == null ? "your interviewer" : pro.getName(),
            s.getScheduledAt(), s.getDurationMin(), s.getDomain(),
            s.getRequestId(), s.getId(),
            p.getAmountPaise(), p.getRazorpayPaymentId(), joinUrl);
        mailer.sendHtml(dev.getEmail(), "Your InterviewAce booking is confirmed", html);
    }

    /** Emails the professional that a developer's payment for their session landed. */
    private void sendPayeePaymentEmail(Payment p) {
        users.findById(p.getPayeeId()).ifPresent(payee -> mailer.send(
            payee.getEmail(),
            "Payment received for session #" + p.getSessionId(),
            "Hi " + payee.getName() + ",\n\n"
                + "₹" + (p.getAmountPaise() / 100) + " was paid for your session #"
                + p.getSessionId() + ". The session is now fully confirmed.\n"
                + "Earnings are settled after the session completes — track them on your Earnings page.\n\n"
                + "— InterviewAce"
        ));
    }

    @Transactional(readOnly = true)
    public Page<PaymentDto> myPayments(Long userId, int page, int size) {
        Page<Payment> pageOfPayments =
            payments.findByPayerIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size));
        // Batch-load payee names so the payer's history shows WHO they paid,
        // in one query instead of a lookup per row.
        List<Long> payeeIds = pageOfPayments.getContent().stream()
            .map(Payment::getPayeeId).filter(java.util.Objects::nonNull).distinct().toList();
        var nameById = new java.util.HashMap<Long, String>();
        for (com.interviewace.user.domain.User u : users.findAllById(payeeIds)) {
            nameById.put(u.getId(), u.getName());
        }
        return pageOfPayments.map(p -> PaymentDto.from(p, nameById.get(p.getPayeeId())));
    }

    /* ─────────────── admin refund console ─────────────── */

    /** All refunds (pending + completed), enriched with payer/payee names. */
    @Transactional(readOnly = true)
    public List<com.interviewace.payment.dto.RefundDto> adminRefunds() {
        List<Payment> list = payments.findByStatusInOrderByUpdatedAtDesc(
            List.of(PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED));
        var ids = new java.util.HashSet<Long>();
        for (Payment p : list) { ids.add(p.getPayerId()); ids.add(p.getPayeeId()); }
        var nameById = new java.util.HashMap<Long, String>();
        for (com.interviewace.user.domain.User u : users.findAllById(ids)) {
            nameById.put(u.getId(), u.getName());
        }
        return list.stream().map(p -> refundDto(p, nameById::get)).toList();
    }

    /** Admin marks a manual refund transfer complete: REFUND_PENDING → REFUNDED. */
    public com.interviewace.payment.dto.RefundDto markRefunded(Long paymentId) {
        Payment p = payments.findById(paymentId)
            .orElseThrow(() -> ApiException.notFound("Payment"));
        if (p.getStatus() != PaymentStatus.REFUND_PENDING) {
            throw ApiException.badRequest("Only refund-pending payments can be marked refunded");
        }
        p.setStatus(PaymentStatus.REFUNDED);
        Payment saved = payments.save(p);
        refundHistory.recordAdmin(saved.getId(), saved.getPayerId(), saved.getAmountPaise(),
            null, saved.getRazorpayPaymentId(),
            com.interviewace.refund.domain.RefundHistory.Status.COMPLETED,
            "Manual refund transfer marked complete");
        audit.log("REFUND_COMPLETED", "payment", saved.getId(), saved.getRazorpayPaymentId());
        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM,
            "Refund completed",
            "Your refund of ₹" + (saved.getAmountPaise() / 100) + " for session #"
                + saved.getSessionId() + " has been processed.",
            "/settings");
        var nameById = new java.util.HashMap<Long, String>();
        users.findById(saved.getPayerId()).ifPresent(u -> nameById.put(u.getId(), u.getName()));
        users.findById(saved.getPayeeId()).ifPresent(u -> nameById.put(u.getId(), u.getName()));
        return refundDto(saved, nameById::get);
    }

    /**
     * Admin manually issues (or overrides to) a refund on a captured payment —
     * the admin's final decision (e.g. a system-failure refund the automatic
     * rules didn't flag). Requires a reason, is audited, and is written to refund
     * history. The automatic refund rules are unchanged; this only sets the
     * payment to REFUND_PENDING for the existing manual transfer workflow.
     */
    public com.interviewace.payment.dto.RefundDto adminIssueRefund(Long paymentId, String reason) {
        if (reason == null || reason.isBlank()) throw ApiException.badRequest("A refund reason is required");
        Payment p = payments.findById(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        if (p.getStatus() == PaymentStatus.REFUNDED) throw ApiException.badRequest("This payment is already refunded");
        if (p.getStatus() != PaymentStatus.SUCCESS && p.getStatus() != PaymentStatus.REFUND_PENDING)
            throw ApiException.badRequest("Only a captured (successful) payment can be refunded");
        p.setStatus(PaymentStatus.REFUND_PENDING);
        Payment saved = payments.save(p);
        // Lifecycle: ISSUED (INITIATED) → payment now PENDING (REFUND_PENDING) → later COMPLETED.
        refundHistory.recordAdmin(saved.getId(), saved.getPayerId(), saved.getAmountPaise(),
            "MANUAL", saved.getRazorpayPaymentId(),
            com.interviewace.refund.domain.RefundHistory.Status.INITIATED, reason);
        audit.log("REFUND_MANUAL_ISSUED", "payment", paymentId, reason);
        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM, "Refund approved",
            "A refund of ₹" + (saved.getAmountPaise() / 100) + " for session #" + saved.getSessionId()
                + " has been approved and is being processed.", "/settings");
        return refundDto(saved, nameLookup(saved)::get);
    }

    /** Admin rejects a pending refund (final decision): REFUND_PENDING → SUCCESS. Audited. */
    public com.interviewace.payment.dto.RefundDto adminRejectRefund(Long paymentId, String reason) {
        if (reason == null || reason.isBlank()) throw ApiException.badRequest("A reason is required to reject a refund");
        Payment p = payments.findById(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        if (p.getStatus() != PaymentStatus.REFUND_PENDING)
            throw ApiException.badRequest("Only a pending refund can be rejected");
        p.setStatus(PaymentStatus.SUCCESS);
        Payment saved = payments.save(p);
        refundHistory.recordAdmin(saved.getId(), saved.getPayerId(), saved.getAmountPaise(),
            null, saved.getRazorpayPaymentId(),
            com.interviewace.refund.domain.RefundHistory.Status.REJECTED, reason);
        audit.log("REFUND_REJECTED", "payment", paymentId, reason);
        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM, "Refund reviewed",
            "After review, a refund for session #" + saved.getSessionId() + " was not approved.", "/settings");
        return refundDto(saved, nameLookup(saved)::get);
    }

    private java.util.Map<Long, String> nameLookup(Payment p) {
        var nameById = new java.util.HashMap<Long, String>();
        users.findById(p.getPayerId()).ifPresent(u -> nameById.put(u.getId(), u.getName()));
        users.findById(p.getPayeeId()).ifPresent(u -> nameById.put(u.getId(), u.getName()));
        return nameById;
    }

    private com.interviewace.payment.dto.RefundDto refundDto(
            Payment p, java.util.function.Function<Long, String> nameOf) {
        String reference = p.getRazorpayPaymentId() != null ? p.getRazorpayPaymentId() : p.getRazorpayOrderId();
        return new com.interviewace.payment.dto.RefundDto(
            p.getId(), p.getSessionId(), p.getPayerId(), nameOf.apply(p.getPayerId()),
            p.getPayeeId(), nameOf.apply(p.getPayeeId()), p.getAmountPaise(), p.getStatus().name(),
            reference, p.getCreatedAt(), p.getUpdatedAt());
    }

    @Transactional(readOnly = true)
    public EarningsDto earnings(Long professionalId) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        Instant thisMonthStart = today.with(TemporalAdjusters.firstDayOfMonth())
            .atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant lastMonthStart = today.minusMonths(1).with(TemporalAdjusters.firstDayOfMonth())
            .atStartOfDay(ZoneOffset.UTC).toInstant();

        // Escrow model: a captured payment is money HELD by the platform, not
        // earnings. Earnings exist only as settlements (created when the session
        // completed with verified attendance), and are net of commission.
        var earned = com.interviewace.settlement.service.SettlementService.EARNED;
        var unpaid = com.interviewace.settlement.service.SettlementService.UNPAID;
        long totalNet = settlements.sumNetByProfessionalAndStatusIn(professionalId, earned);
        long pendingNet = settlements.sumNetByProfessionalAndStatusIn(professionalId, unpaid);
        long paidNet = settlements.sumNetByProfessionalAndStatusIn(
            professionalId, java.util.Set.of(com.interviewace.settlement.domain.SettlementStatus.PAID));
        long gross = settlements.sumGrossByProfessionalAndStatusIn(professionalId, earned);
        long commission = settlements.sumCommissionByProfessionalAndStatusIn(professionalId, earned);
        // This month = open-ended from the 1st; last month = bounded [1st, thisMonthStart).
        long thisMonth = settlements.sumNetByProfessionalAndStatusInSince(
            professionalId, earned, thisMonthStart);
        long lastMonth = settlements.sumNetByProfessionalAndStatusInBetween(
            professionalId, earned, lastMonthStart, thisMonthStart);
        long count = settlements.countByProfessionalIdAndStatusIn(professionalId, earned);

        return new EarningsDto(totalNet, pendingNet, thisMonth, lastMonth, (int) count,
            gross, commission, paidNet);
    }

    /** Enriched transaction rows for the professional's earnings table. */
    @Transactional(readOnly = true)
    public Page<com.interviewace.payment.dto.EarningTxnDto> earningTransactions(Long professionalId, int page, int size) {
        Page<Payment> pageOfPayments = payments.findByPayeeIdOrderByCreatedAtDesc(professionalId, PageRequest.of(page, size));
        // Batch-load referenced sessions in one query instead of one lookup per row.
        List<Long> sessionIds = pageOfPayments.getContent().stream()
            .map(Payment::getSessionId).filter(java.util.Objects::nonNull).distinct().toList();
        var sessionById = new java.util.HashMap<Long, MockSession>();
        for (MockSession s : sessions.findAllById(sessionIds)) sessionById.put(s.getId(), s);
        return pageOfPayments
            .map(p -> {
                String devName = "Developer";
                String domain = "Mock";
                Integer duration = null;
                MockSession s = p.getSessionId() == null ? null : sessionById.get(p.getSessionId());
                if (s != null) {
                    if (s.getDeveloper() != null && s.getDeveloper().getName() != null) {
                        devName = s.getDeveloper().getName();
                    }
                    if (s.getDomain() != null) domain = s.getDomain();
                    duration = s.getDurationMin();
                }
                String status = switch (p.getStatus()) {
                    case SUCCESS -> "paid";
                    case PENDING, AUTHORIZED -> "pending";
                    default -> p.getStatus().name().toLowerCase();
                };
                return new com.interviewace.payment.dto.EarningTxnDto(
                    p.getId(), p.getSessionId(), devName, domain, duration,
                    p.getAmountPaise(), status, p.getUpdatedAt());
            });
    }
}
