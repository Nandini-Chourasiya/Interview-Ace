package com.interviewace.refund;

import com.interviewace.common.ApiException;
import com.interviewace.common.mail.EmailTemplates;
import com.interviewace.common.mail.Mailer;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.payment.domain.RefundReasonCode;
import com.interviewace.payment.domain.RefundState;
import com.interviewace.payment.service.RazorpayClient;
import com.interviewace.payment.service.RefundProviderException;
import com.interviewace.refund.domain.RefundDetails;
import com.interviewace.refund.domain.RefundHistory;
import com.interviewace.refund.dto.RefundDtos.MyRefundDto;
import com.interviewace.refund.dto.RefundDtos.RefundActionRequiredDto;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The single owner of every refund-state transition.
 *
 * <p>Refunds default to the automatic path: the provider sends the money back to
 * the original payment method using the payment id we already stored at
 * checkout, so no candidate ever has to hand over a UPI id or bank account.
 * Financial details are requested only when that path actually fails.
 *
 * <p><b>Webhook is the source of truth.</b> A successful API call moves the
 * refund to {@link RefundState#PROCESSING} and nothing further — the provider can
 * still fail a refund it accepted, so {@link RefundState#COMPLETED} is only ever
 * written from a {@code refund.processed} webhook or from an admin recording a
 * manual transfer.
 *
 * <p><b>Duplicate refunds are structurally prevented</b> by four layers: a
 * pessimistic row lock while a refund is claimed, a state guard that rejects any
 * attempt from {@code PROCESSING}/{@code COMPLETED}, the entity's optimistic
 * {@code @Version}, and a unique index on the provider refund id.
 *
 * <p>Everything else is reused, not reimplemented: {@link PaymentRepository} for
 * state, {@link RefundHistoryService} for the business record,
 * {@link com.interviewace.audit.AuditService} for the audit trail,
 * {@link NotificationService} and {@link Mailer} for delivery.
 */
@Service
@Transactional
public class RefundProcessingService {

    private static final Logger log = LoggerFactory.getLogger(RefundProcessingService.class);

    /** Refund method recorded when the provider returns money to the source. */
    private static final String METHOD_ORIGINAL = "ORIGINAL";

    @Value("${interviewace.frontend-url:}")
    private String frontendUrl;

    private final PaymentRepository payments;
    private final RefundDetailsRepository refundDetailsRepo;
    private final RefundHistoryService refundHistory;
    private final RazorpayClient razorpay;
    private final NotificationService notifications;
    private final UserRepository users;
    private final Mailer mailer;
    private final com.interviewace.audit.AuditService audit;

    public RefundProcessingService(PaymentRepository payments,
                                   RefundDetailsRepository refundDetailsRepo,
                                   RefundHistoryService refundHistory,
                                   RazorpayClient razorpay,
                                   NotificationService notifications,
                                   UserRepository users,
                                   Mailer mailer,
                                   com.interviewace.audit.AuditService audit) {
        this.payments = payments;
        this.refundDetailsRepo = refundDetailsRepo;
        this.refundHistory = refundHistory;
        this.razorpay = razorpay;
        this.notifications = notifications;
        this.users = users;
        this.mailer = mailer;
        this.audit = audit;
    }

    /* ══════════════════ 1. approve ══════════════════ */

    /**
     * Approve a refund on a captured payment. Does not move any money — it makes
     * the refund actionable in the admin console. Used by the admin override and
     * by the automatic policy paths (settlement, cancellation).
     */
    public Payment approve(Long paymentId, RefundReasonCode reasonCode, String notes, boolean systemInitiated) {
        if (reasonCode == null) {
            throw ApiException.badRequest("A refund reason is required");
        }
        // "Other" carries no meaning on its own — it must be explained.
        if (reasonCode == RefundReasonCode.OTHER && (notes == null || notes.isBlank())) {
            throw ApiException.badRequest("Describe the refund reason in the notes when choosing \"Other\"");
        }
        Payment p = lock(paymentId);
        RefundState state = p.effectiveRefundState();
        if (state == RefundState.COMPLETED) {
            throw ApiException.conflict("This payment has already been refunded");
        }
        if (state.isInFlight()) {
            throw ApiException.conflict("A refund for this payment is already being processed");
        }
        if (p.getStatus() != PaymentStatus.SUCCESS && p.getStatus() != PaymentStatus.REFUND_PENDING) {
            throw ApiException.badRequest("Only a captured (successful) payment can be refunded");
        }

        p.setRefundReasonCode(reasonCode);
        p.setRefundNotes(trim(notes, 1000));
        transition(p, RefundState.APPROVED);
        Payment saved = payments.save(p);

        String reason = reasonCode.describe(notes);
        recordHistory(saved, RefundHistory.Status.INITIATED, METHOD_ORIGINAL,
            saved.getRazorpayPaymentId(), reason, reasonCode, systemInitiated);
        audit.log("REFUND_APPROVED", "payment", saved.getId(), reason);

        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM, "Refund approved",
            "A refund of " + rupees(saved) + " for session #" + saved.getSessionId()
                + " has been approved and will be processed shortly.", "/settings");
        emailCandidate(saved, "Your refund has been approved",
            EmailTemplates.refundApproved(candidateName(saved), saved.getAmountPaise(),
                saved.getSessionId(), reference(saved), refundsUrl()));
        return saved;
    }

    /* ══════════════════ 2. automatic processing ══════════════════ */

    /**
     * Send the refund to the payment provider, returning the money to the
     * original payment method.
     *
     * <p>The payment row is locked and moved to {@code PROCESSING} <em>before</em>
     * the provider is called, so a concurrent attempt blocks on the lock and then
     * fails the state guard rather than issuing a second refund. On provider
     * refusal this does not throw: the failure is recorded, both parties are told,
     * and the refund drops into the manual fallback — the admin gets a normal
     * response describing what happened.
     */
    public Payment processAutomatic(Long paymentId) {
        Payment p = lock(paymentId);
        RefundState state = p.effectiveRefundState();

        if (state == RefundState.COMPLETED) {
            throw ApiException.conflict("This payment has already been refunded");
        }
        if (state.isInFlight()) {
            throw ApiException.conflict(
                "A refund for this payment is already with the payment provider — "
                + "wait for it to be confirmed before trying again");
        }
        if (!state.canProcessAutomatically()) {
            throw ApiException.badRequest("This payment has no approved refund to process");
        }
        if (p.getRazorpayPaymentId() == null || p.getRazorpayPaymentId().isBlank()) {
            // Nothing to refund against — go straight to the manual fallback
            // rather than pretending an automatic attempt was made.
            return failAndFallBack(p, "This payment has no provider payment id, so it cannot be "
                + "refunded to the original payment method.");
        }

        long amount = p.getAmountPaise() == null ? 0L : p.getAmountPaise();
        if (amount <= 0) {
            throw ApiException.badRequest("Refund amount must be greater than zero");
        }

        // Claim the refund under the row lock before any external call.
        transition(p, RefundState.PROCESSING);
        p.setRefundInitiatedAt(Instant.now());
        p.setRefundFailureReason(null);
        Payment claimed = payments.saveAndFlush(p);

        Map<String, String> notes = new LinkedHashMap<>();
        notes.put("payment_id", String.valueOf(claimed.getId()));
        if (claimed.getSessionId() != null) notes.put("session_id", String.valueOf(claimed.getSessionId()));
        if (claimed.getRefundReasonCode() != null) notes.put("reason", claimed.getRefundReasonCode().name());

        RazorpayClient.RefundResult result;
        try {
            result = razorpay.refund(claimed.getRazorpayPaymentId(), amount, notes);
        } catch (RefundProviderException e) {
            log.warn("Automatic refund rejected by provider for payment {}: {}", claimed.getId(), e.getMessage());
            return failAndFallBack(claimed, e.getMessage());
        }

        if (result.isFailed()) {
            return failAndFallBack(claimed, "The payment provider could not process the refund.");
        }

        claimed.setRazorpayRefundId(result.refundId());
        Payment saved = payments.save(claimed);

        recordHistory(saved, RefundHistory.Status.PROCESSING, METHOD_ORIGINAL, result.refundId(),
            "Refund sent to the payment provider — awaiting confirmation",
            saved.getRefundReasonCode(), false);
        audit.log("REFUND_PROCESSING", "payment", saved.getId(),
            "Provider refund " + result.refundId() + " created (status: " + result.status() + ")");

        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM, "Refund processing",
            "Your refund of " + rupees(saved) + " is on its way back to your original payment method.",
            "/settings");
        emailCandidate(saved, "Your refund is being processed",
            EmailTemplates.refundProcessing(candidateName(saved), saved.getAmountPaise(),
                saved.getSessionId(), reference(saved), refundsUrl()));
        return saved;
    }

    /* ══════════════════ 3. webhook confirmations (source of truth) ══════════════════ */

    /**
     * Provider confirmed the refund reached the candidate. This is the only path
     * to {@code COMPLETED} for an automatic refund — deliberately not the API
     * response, which merely means "accepted".
     */
    public void onProviderRefundProcessed(String providerPaymentId, String refundId) {
        Payment p = findForWebhook(providerPaymentId, refundId);
        if (p == null) return;
        if (p.effectiveRefundState() == RefundState.COMPLETED) {
            log.info("Refund webhook for payment {} ignored — already completed", p.getId());
            return;
        }
        if (refundId != null && p.getRazorpayRefundId() == null) p.setRazorpayRefundId(refundId);
        completeInternal(p, METHOD_ORIGINAL, refundId,
            "Refund confirmed by the payment provider", false);
    }

    /**
     * Provider failed a refund it had previously accepted. Moves straight into
     * the manual fallback and tells the candidate and every admin.
     */
    public void onProviderRefundFailed(String providerPaymentId, String refundId, String providerReason) {
        Payment p = findForWebhook(providerPaymentId, refundId);
        if (p == null) return;
        if (p.effectiveRefundState() == RefundState.COMPLETED) {
            log.warn("Refund-failed webhook for payment {} ignored — refund already completed", p.getId());
            return;
        }
        failAndFallBack(p, providerReason == null || providerReason.isBlank()
            ? "The payment provider could not complete the refund."
            : providerReason);
    }

    /** Provider acknowledged the refund request; keep our reference in sync. */
    public void onProviderRefundCreated(String providerPaymentId, String refundId) {
        Payment p = findForWebhook(providerPaymentId, refundId);
        if (p == null) return;
        RefundState state = p.effectiveRefundState();
        if (state == RefundState.COMPLETED || state == RefundState.PROCESSING) {
            if (refundId != null && p.getRazorpayRefundId() == null) {
                p.setRazorpayRefundId(refundId);
                payments.save(p);
            }
            return;
        }
        // A refund raised directly in the provider dashboard, outside our console.
        if (refundId != null) p.setRazorpayRefundId(refundId);
        p.setRefundInitiatedAt(Instant.now());
        transition(p, RefundState.PROCESSING);
        payments.save(p);
        recordHistory(p, RefundHistory.Status.PROCESSING, METHOD_ORIGINAL, refundId,
            "Refund created at the payment provider", p.getRefundReasonCode(), true);
        audit.log("REFUND_PROCESSING", "payment", p.getId(), "Provider-initiated refund " + refundId);
    }

    /* ══════════════════ 4. manual fallback ══════════════════ */

    /**
     * Record a refund failure and move the refund onto the manual path. If the
     * candidate already has a payout destination on file we skip straight to
     * {@code MANUAL_PENDING}; otherwise we ask them for one — the only situation
     * in which this platform requests financial details.
     */
    private Payment failAndFallBack(Payment p, String failureReason) {
        String reason = trim(failureReason, 500);
        p.setRefundFailureReason(reason);

        recordHistory(p, RefundHistory.Status.FAILED, METHOD_ORIGINAL, p.getRazorpayRefundId(),
            reason, p.getRefundReasonCode(), true);
        audit.log("REFUND_FAILED", "payment", p.getId(), reason);

        boolean hasDestination = refundDetailsRepo.findById(p.getPayerId())
            .map(RefundProcessingService::hasUsableDestination).orElse(false);

        if (hasDestination) {
            transition(p, RefundState.MANUAL_PENDING);
            recordHistory(p, RefundHistory.Status.DETAILS_SUBMITTED, null, null,
                "Candidate already has refund details on file — ready for manual transfer",
                p.getRefundReasonCode(), true);
        } else {
            transition(p, RefundState.AWAITING_CANDIDATE_DETAILS);
            recordHistory(p, RefundHistory.Status.AWAITING_DETAILS, null, null,
                "Candidate asked to provide a refund destination", p.getRefundReasonCode(), true);
        }
        Payment saved = payments.save(p);

        notifyRefundFailure(saved, reason, hasDestination);
        return saved;
    }

    /** Both sides must know an automatic refund failed: the candidate and every admin. */
    private void notifyRefundFailure(Payment p, String reason, boolean hasDestination) {
        boolean actionRequired = !hasDestination;

        notifications.notify(p.getPayerId(), NotificationType.SYSTEM,
            actionRequired ? "Action required — refund details needed" : "Refund needs a manual transfer",
            actionRequired
                ? "We couldn't return your " + rupees(p) + " to your original payment method. "
                  + "Please add a refund destination so we can send it to you."
                : "We couldn't return your " + rupees(p) + " to your original payment method. "
                  + "We'll transfer it to your saved refund destination shortly.",
            "/settings");

        if (actionRequired) {
            emailCandidate(p, "Action required: we need your refund details",
                EmailTemplates.refundActionRequired(candidateName(p), p.getAmountPaise(),
                    p.getSessionId(), reference(p), refundsUrl()));
        } else {
            emailCandidate(p, "Your refund is being transferred manually",
                EmailTemplates.refundManualPending(candidateName(p), p.getAmountPaise(),
                    p.getSessionId(), reference(p), refundsUrl()));
        }

        String adminBody = "Automatic refund failed for payment #" + p.getId()
            + " (" + rupees(p) + ", session #" + p.getSessionId() + "): " + reason;
        for (User admin : users.findByRole(Role.ADMIN)) {
            notifications.notify(admin.getId(), NotificationType.SYSTEM,
                "Automatic refund failed", adminBody, "/admin");
            if (admin.getEmail() != null) {
                mailer.sendHtml(admin.getEmail(), "Automatic refund failed — payment #" + p.getId(),
                    EmailTemplates.refundFailedAdminAlert(p.getId(), p.getSessionId(),
                        p.getAmountPaise(), candidateName(p), reason, actionRequired, adminUrl()));
            }
        }
    }

    /**
     * Called when a candidate saves refund details. If one of their refunds is
     * waiting on exactly that, it becomes actionable for the admin immediately.
     */
    public void onCandidateRefundDetailsSubmitted(Long userId) {
        List<Payment> waiting = payments
            .findByPayerIdAndStatusInOrderByUpdatedAtDesc(userId, List.of(PaymentStatus.REFUND_PENDING))
            .stream()
            .filter(p -> p.effectiveRefundState() == RefundState.AWAITING_CANDIDATE_DETAILS)
            .toList();
        if (waiting.isEmpty()) return;

        for (Payment p : waiting) {
            transition(p, RefundState.MANUAL_PENDING);
            payments.save(p);
            recordHistory(p, RefundHistory.Status.DETAILS_SUBMITTED, null, null,
                "Candidate submitted their refund destination", p.getRefundReasonCode(), true);
            audit.log("REFUND_DETAILS_SUBMITTED", "payment", p.getId(),
                "Candidate provided a refund destination; ready for manual transfer");
            for (User admin : users.findByRole(Role.ADMIN)) {
                notifications.notify(admin.getId(), NotificationType.SYSTEM,
                    "Refund details received",
                    "Payment #" + p.getId() + " (" + rupees(p) + ") is ready for a manual refund transfer.",
                    "/admin");
            }
        }
    }

    /**
     * Admin explicitly chooses the manual route without waiting for an automatic
     * failure (e.g. the original method is known to be closed).
     */
    public Payment requestManualFallback(Long paymentId, String reason) {
        Payment p = lock(paymentId);
        RefundState state = p.effectiveRefundState();
        if (state == RefundState.COMPLETED) {
            throw ApiException.conflict("This payment has already been refunded");
        }
        if (state.isInFlight()) {
            throw ApiException.conflict(
                "A refund is already with the payment provider — wait for it to be confirmed or fail");
        }
        if (state == RefundState.NONE) {
            throw ApiException.badRequest("Approve the refund before switching to a manual transfer");
        }
        return failAndFallBack(p, trim(reason, 500) == null
            ? "An administrator chose to refund this payment manually."
            : reason.trim());
    }

    /* ══════════════════ 5. manual completion ══════════════════ */

    /**
     * Admin records that they transferred the money by hand. Blocked while a
     * provider refund is in flight — that is precisely the window in which a
     * manual transfer would pay the candidate twice.
     */
    public Payment completeManual(Long paymentId, String method, String utr, String notes) {
        Payment p = lock(paymentId);
        RefundState state = p.effectiveRefundState();
        if (state == RefundState.COMPLETED) {
            throw ApiException.conflict("This payment has already been refunded");
        }
        if (state.isInFlight()) {
            throw ApiException.conflict(
                "This refund is currently being processed by the payment provider. Wait for it to be "
                + "confirmed or fail before recording a manual transfer — otherwise the candidate "
                + "could be refunded twice.");
        }
        if (!state.canCompleteManually()) {
            throw ApiException.badRequest("This payment has no refund awaiting a manual transfer");
        }
        String m = method == null || method.isBlank() ? "MANUAL" : method.trim().toUpperCase();
        String detail = "Manual refund transferred via " + m
            + (utr == null || utr.isBlank() ? "" : " (ref " + utr.trim() + ")")
            + (notes == null || notes.isBlank() ? "" : " — " + notes.trim());
        return completeInternal(p, m, trim(utr, 120), detail, true);
    }

    /** Shared terminal transition for both the automatic and manual paths. */
    private Payment completeInternal(Payment p, String method, String reference,
                                     String detail, boolean adminActor) {
        transition(p, RefundState.COMPLETED);
        p.setRefundCompletedAt(Instant.now());
        Payment saved = payments.save(p);

        recordHistory(saved, RefundHistory.Status.COMPLETED, method, reference, detail,
            saved.getRefundReasonCode(), !adminActor);
        audit.log("REFUND_COMPLETED", "payment", saved.getId(), detail);

        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM, "Refund completed",
            "Your refund of " + rupees(saved) + " for session #" + saved.getSessionId()
                + " has been processed.", "/settings");
        emailCandidate(saved, "Your refund has been completed",
            EmailTemplates.refundCompleted(candidateName(saved), saved.getAmountPaise(),
                saved.getSessionId(), reference(saved), method, refundsUrl()));
        return saved;
    }

    /* ══════════════════ 6. rejection ══════════════════ */

    /** Admin decides against a refund; the payment returns to SUCCESS. */
    public Payment reject(Long paymentId, String reason) {
        if (reason == null || reason.isBlank()) {
            throw ApiException.badRequest("A reason is required to reject a refund");
        }
        Payment p = lock(paymentId);
        RefundState state = p.effectiveRefundState();
        if (state == RefundState.COMPLETED) {
            throw ApiException.conflict("This payment has already been refunded and cannot be rejected");
        }
        if (state.isInFlight()) {
            throw ApiException.conflict(
                "This refund is already with the payment provider and can no longer be rejected");
        }
        if (!state.canReject()) {
            throw ApiException.badRequest("Only a pending refund can be rejected");
        }
        p.setRefundState(RefundState.NONE);
        p.setStatus(PaymentStatus.SUCCESS);
        p.setRefundFailureReason(null);
        Payment saved = payments.save(p);

        recordHistory(saved, RefundHistory.Status.REJECTED, null, saved.getRazorpayPaymentId(),
            reason.trim(), saved.getRefundReasonCode(), false);
        audit.log("REFUND_REJECTED", "payment", saved.getId(), reason.trim());
        notifications.notify(saved.getPayerId(), NotificationType.SYSTEM, "Refund reviewed",
            "After review, a refund for session #" + saved.getSessionId() + " was not approved.",
            "/settings");
        return saved;
    }

    /* ══════════════════ 7. candidate-facing reads ══════════════════ */

    /**
     * What this candidate needs to know (and possibly do) about their refunds.
     * {@code required} is what gates the refund-details form — when it is false
     * the candidate is never asked for financial information.
     */
    @Transactional(readOnly = true)
    public RefundActionRequiredDto myRefunds(Long userId) {
        List<MyRefundDto> refunds = payments
            .findByPayerIdAndStatusInOrderByUpdatedAtDesc(userId,
                List.of(PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED))
            .stream()
            .map(RefundProcessingService::toMyRefund)
            .toList();
        boolean required = refunds.stream().anyMatch(MyRefundDto::actionRequired);
        return new RefundActionRequiredDto(required, refunds);
    }

    private static MyRefundDto toMyRefund(Payment p) {
        RefundState state = p.effectiveRefundState();
        boolean actionRequired = state == RefundState.AWAITING_CANDIDATE_DETAILS;
        return new MyRefundDto(
            p.getId(), p.getSessionId(), p.getAmountPaise() == null ? 0L : p.getAmountPaise(),
            state.name(), statusLabel(state), reference(p), actionRequired,
            // Only the plain-language consequence is shown to the candidate; the
            // raw provider error stays in the admin console.
            actionRequired || state == RefundState.MANUAL_PENDING
                ? "We couldn't return the money to your original payment method."
                : null,
            p.getRefundInitiatedAt(), p.getRefundCompletedAt(), p.getUpdatedAt());
    }

    private static String statusLabel(RefundState state) {
        return switch (state) {
            case NONE -> "No refund";
            case APPROVED -> "Refund approved";
            case PROCESSING -> "Refund processing";
            case COMPLETED -> "Refund completed";
            case FAILED -> "Refund failed";
            case AWAITING_CANDIDATE_DETAILS -> "Action required — refund details needed";
            case MANUAL_PENDING -> "Manual refund in progress";
        };
    }

    /* ══════════════════ helpers ══════════════════ */

    /**
     * Load a payment under a write lock. Every mutating path goes through here,
     * so concurrent refund attempts on one payment are serialised at the database.
     */
    private Payment lock(Long paymentId) {
        Payment p = payments.findByIdForUpdate(paymentId)
            .orElseThrow(() -> ApiException.notFound("Payment"));
        // Normalise legacy/settlement-written rows so subsequent reads and
        // queries see an explicit state rather than the derived fallback.
        if (p.getRefundState() == null) p.setRefundState(p.effectiveRefundState());
        return p;
    }

    /** Apply a refund state and keep the coarse payment status consistent with it. */
    private static void transition(Payment p, RefundState next) {
        p.setRefundState(next);
        p.setStatus(next.toPaymentStatus(p.getStatus()));
    }

    private Payment findForWebhook(String providerPaymentId, String refundId) {
        Payment p = null;
        if (refundId != null && !refundId.isBlank()) {
            p = payments.findByRazorpayRefundId(refundId).orElse(null);
        }
        if (p == null && providerPaymentId != null && !providerPaymentId.isBlank()) {
            p = payments.findByRazorpayPaymentId(providerPaymentId).orElse(null);
        }
        if (p == null) {
            log.warn("Refund webhook for unknown payment (provider payment {}, refund {})",
                providerPaymentId, refundId);
            return null;
        }
        if (p.getRefundState() == null) p.setRefundState(p.effectiveRefundState());
        return p;
    }

    private void recordHistory(Payment p, RefundHistory.Status status, String method, String reference,
                               String reason, RefundReasonCode code, boolean system) {
        String codeName = code == null ? null : code.name();
        long amount = p.getAmountPaise() == null ? 0L : p.getAmountPaise();
        if (system) {
            refundHistory.recordSystem(p.getId(), p.getPayerId(), amount, method, reference, status, reason, codeName);
        } else {
            refundHistory.recordAdmin(p.getId(), p.getPayerId(), amount, method, reference, status, reason, codeName);
        }
    }

    private static boolean hasUsableDestination(RefundDetails rd) {
        return switch (rd.getMethod()) {
            case UPI -> rd.getUpiId() != null && !rd.getUpiId().isBlank();
            case BANK -> rd.getBankAccountNumberEnc() != null && rd.getBankIfsc() != null;
            case ORIGINAL -> false;
        };
    }

    /** Our own refund reference — stable, provider-agnostic, safe to show a candidate. */
    private static String reference(Payment p) {
        return "IA-REF-" + p.getId();
    }

    private static String rupees(Payment p) {
        long paise = p.getAmountPaise() == null ? 0L : p.getAmountPaise();
        return "₹" + (paise / 100);
    }

    private String candidateName(Payment p) {
        return users.findById(p.getPayerId()).map(User::getName).orElse("there");
    }

    private void emailCandidate(Payment p, String subject, String html) {
        users.findById(p.getPayerId())
            .filter(u -> u.getEmail() != null && !u.getEmail().isBlank())
            .ifPresent(u -> mailer.sendHtml(u.getEmail(), subject, html));
    }

    private String refundsUrl() {
        return frontendUrl == null || frontendUrl.isBlank() ? null : frontendUrl + "/settings";
    }

    private String adminUrl() {
        return frontendUrl == null || frontendUrl.isBlank() ? null : frontendUrl + "/admin";
    }

    private static String trim(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}
