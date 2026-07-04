package com.interviewace.payment.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.ApiException;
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

    private final PaymentRepository payments;
    private final MockSessionRepository sessions;
    private final ProfessionalProfileRepository proProfiles;
    private final RazorpayClient razorpay;
    private final RazorpayProperties razorpayProps;
    private final NotificationService notifications;
    private final UserRepository users;
    private final Mailer mailer;

    public PaymentService(PaymentRepository payments,
                          MockSessionRepository sessions,
                          ProfessionalProfileRepository proProfiles,
                          RazorpayClient razorpay,
                          RazorpayProperties razorpayProps,
                          NotificationService notifications,
                          UserRepository users,
                          Mailer mailer) {
        this.payments = payments;
        this.sessions = sessions;
        this.proProfiles = proProfiles;
        this.razorpay = razorpay;
        this.razorpayProps = razorpayProps;
        this.notifications = notifications;
        this.users = users;
        this.mailer = mailer;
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
        p.setRazorpayPaymentId(req.razorpayPaymentId());
        p.setRazorpaySignature(req.razorpaySignature());
        p.setStatus(PaymentStatus.SUCCESS);
        Payment saved = payments.save(p);
        notifications.notify(
            saved.getPayeeId(),
            NotificationType.PAYMENT_RECEIVED,
            "Payment received",
            "₹" + (saved.getAmountPaise() / 100) + " for session #" + saved.getSessionId(),
            "/earnings"
        );
        users.findById(saved.getPayerId()).ifPresent(payer -> mailer.send(
            payer.getEmail(),
            "Payment confirmation — InterviewAce",
            "Hi " + payer.getName() + ",\n\n"
                + "We received your payment of ₹" + (saved.getAmountPaise() / 100)
                + " for session #" + saved.getSessionId() + ".\n"
                + "Payment reference: " + saved.getRazorpayPaymentId() + "\n\n"
                + "You can view your billing history any time from Settings → Billing.\n\n"
                + "— InterviewAce"
        ));
        return PaymentDto.from(saved);
    }

    /** Razorpay webhook (verified before reaching this method). */
    public void handleWebhook(String event, String orderId, String paymentId) {
        Optional<Payment> opt = payments.findByRazorpayOrderId(orderId);
        if (opt.isEmpty()) {
            log.warn("Webhook for unknown order {}", orderId);
            return;
        }
        Payment p = opt.get();
        switch (event) {
            case "payment.captured", "order.paid" -> {
                p.setStatus(PaymentStatus.SUCCESS);
                p.setRazorpayPaymentId(paymentId);
            }
            case "payment.failed" -> p.setStatus(PaymentStatus.FAILED);
            case "refund.processed" -> p.setStatus(PaymentStatus.REFUNDED);
            default -> log.info("Ignoring webhook event: {}", event);
        }
        payments.save(p);
    }

    @Transactional(readOnly = true)
    public Page<PaymentDto> myPayments(Long userId, int page, int size) {
        return payments.findByPayerIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size))
            .map(PaymentDto::from);
    }

    @Transactional(readOnly = true)
    public EarningsDto earnings(Long professionalId) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        Instant thisMonthStart = today.with(TemporalAdjusters.firstDayOfMonth())
            .atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant lastMonthStart = today.minusMonths(1).with(TemporalAdjusters.firstDayOfMonth())
            .atStartOfDay(ZoneOffset.UTC).toInstant();

        long total = payments.sumAmountByPayeeAndStatus(professionalId, PaymentStatus.SUCCESS);
        long thisMonth = payments.sumAmountByPayeeAndStatusBetween(
            professionalId, PaymentStatus.SUCCESS, thisMonthStart, null);
        long lastMonth = payments.sumAmountByPayeeAndStatusBetween(
            professionalId, PaymentStatus.SUCCESS, lastMonthStart, thisMonthStart);
        long count = payments.countByPayeeIdAndStatus(professionalId, PaymentStatus.SUCCESS);

        // Pending payout = total earned minus amounts already paid out. No
        // payout mechanism exists yet, so paid-out is always 0 and pending
        // intentionally equals total — revisit when the payout table is wired in.
        return new EarningsDto(total, total, thisMonth, lastMonth, (int) count);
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
