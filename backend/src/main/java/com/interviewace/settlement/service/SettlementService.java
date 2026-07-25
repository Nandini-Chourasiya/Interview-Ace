package com.interviewace.settlement.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.attendance.AttendanceService;
import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.settlement.SettlementRepository;
import com.interviewace.settlement.domain.PayoutMethod;
import com.interviewace.settlement.domain.Settlement;
import com.interviewace.settlement.domain.SettlementStatus;
import com.interviewace.settlement.dto.FinanceAnalyticsDto;
import com.interviewace.settlement.dto.SettlementDetailDto;
import com.interviewace.settlement.dto.SettlementDto;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.User;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Phase-1 marketplace settlement.
 *
 * The developer's payment is captured into the PLATFORM Razorpay account and
 * held there (escrow semantics — it is not the professional's earnings yet).
 * When the session completes, attendance is verified and a Settlement row is
 * created: gross = what the developer paid, commission = configurable platform
 * cut (default 8.5%), net = gross - commission. An admin reviews the queue,
 * transfers the net amount manually (UPI/bank from the professional's verified
 * payout details), and records the UTR — only then is the settlement PAID and
 * the money considered the professional's.
 *
 * Phase-2 (Razorpay Payouts API / scheduled payouts) can automate the
 * APPROVED → PAID transition without touching payment capture or this ledger.
 */
@Service
@Transactional
public class SettlementService {

    private static final Logger log = LoggerFactory.getLogger(SettlementService.class);

    /** Settlement states that count as real (eligible) earnings for the professional. */
    public static final Set<SettlementStatus> EARNED = EnumSet.of(
        SettlementStatus.PENDING_ADMIN_APPROVAL, SettlementStatus.ON_HOLD,
        SettlementStatus.APPROVED, SettlementStatus.PAID);
    public static final Set<SettlementStatus> UNPAID = EnumSet.of(
        SettlementStatus.PENDING_ADMIN_APPROVAL, SettlementStatus.ON_HOLD, SettlementStatus.APPROVED);

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    /** Developers can dispute a completed session for this long. */
    private static final java.time.Duration DISPUTE_WINDOW = java.time.Duration.ofHours(48);

    private final SettlementRepository settlements;
    private final PaymentRepository payments;
    private final MockSessionRepository sessions;
    private final UserRepository users;
    private final ProfessionalProfileRepository proProfiles;
    private final AttendanceService attendance;
    private final NotificationService notifications;
    private final EntityManager em;
    private final com.interviewace.refund.RefundHistoryService refundHistory;
    private final com.interviewace.audit.AuditService audit;

    private final BigDecimal commissionPct;      // env default; DB setting overrides
    private final int minAttendancePct;          // env default; DB setting overrides
    private final com.interviewace.settings.PlatformSettingsService settings;

    public SettlementService(SettlementRepository settlements,
                             PaymentRepository payments,
                             MockSessionRepository sessions,
                             UserRepository users,
                             ProfessionalProfileRepository proProfiles,
                             AttendanceService attendance,
                             NotificationService notifications,
                             EntityManager em,
                             com.interviewace.refund.RefundHistoryService refundHistory,
                             com.interviewace.audit.AuditService audit,
                             @Value("${interviewace.payments.commission-percent:8.5}") BigDecimal commissionPct,
                             @Value("${interviewace.payments.min-attendance-percent:80}") int minAttendancePct,
                             com.interviewace.settings.PlatformSettingsService settings) {
        this.settlements = settlements;
        this.payments = payments;
        this.sessions = sessions;
        this.users = users;
        this.proProfiles = proProfiles;
        this.attendance = attendance;
        this.notifications = notifications;
        this.em = em;
        this.refundHistory = refundHistory;
        this.audit = audit;
        this.commissionPct = commissionPct;
        this.minAttendancePct = minAttendancePct;
        this.settings = settings;
    }

    /* ─────────────── creation (called on session completion) ─────────────── */

    /**
     * Called by SessionService the moment a PROFESSIONAL session transitions to
     * COMPLETED. Verifies attendance and creates the settlement row:
     *
     *  - professional never joined  → NOT_ELIGIBLE + payment REFUND_PENDING
     *                                 (developer gets 100% back — no-show rule)
     *  - developer never joined     → PENDING_ADMIN_APPROVAL (professional
     *                                 attended and is paid — developer no-show)
     *  - either side below the attendance threshold → ON_HOLD for admin review
     *  - otherwise                  → PENDING_ADMIN_APPROVAL
     *
     * Idempotent: settlement.session_id is UNIQUE and an existing row wins.
     * Unpaid sessions create nothing (there is no money to settle).
     */
    public void onProfessionalSessionCompleted(Long sessionId) {
        MockSession s = sessions.findById(sessionId).orElse(null);
        if (s == null || s.getSessionType() != SessionType.PROFESSIONAL) return;
        if (settlements.findBySessionId(sessionId).isPresent()) return;

        Payment payment = payments.findBySessionId(sessionId)
            .filter(p -> p.getStatus() == PaymentStatus.SUCCESS)
            .orElse(null);
        if (payment == null) {
            log.info("Session {} completed without a successful payment — no settlement", sessionId);
            return;
        }

        int durationSec = (s.getDurationMin() == null ? 45 : s.getDurationMin()) * 60;
        Instant end = s.getEndedAt() == null ? Instant.now() : s.getEndedAt();
        Long devId = s.getDeveloper().getId();
        Long proId = s.getProfessional().getId();
        int devSec = attendance.attendedSeconds(sessionId, devId, end);
        int proSec = attendance.attendedSeconds(sessionId, proId, end);
        int devPct = Math.min(100, Math.round(devSec * 100f / durationSec));
        int proPct = Math.min(100, Math.round(proSec * 100f / durationSec));

        // Effective rates: an admin-set DB override wins, else the env default.
        BigDecimal effCommissionPct = settings.getDecimal(
            com.interviewace.settings.PlatformSettingsService.COMMISSION_PERCENT, commissionPct);
        int effMinAttendancePct = settings.getInt(
            com.interviewace.settings.PlatformSettingsService.MIN_ATTENDANCE_PERCENT, minAttendancePct);

        long gross = payment.getAmountPaise();
        long commission = effCommissionPct.multiply(BigDecimal.valueOf(gross))
            .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP).longValueExact();
        long net = gross - commission;

        Settlement st = new Settlement();
        st.setSessionId(sessionId);
        st.setPaymentId(payment.getId());
        st.setProfessionalId(proId);
        st.setDeveloperId(devId);
        st.setGrossPaise(gross);
        st.setCommissionPct(effCommissionPct);
        st.setCommissionPaise(commission);
        st.setNetPaise(net);
        st.setDevAttendanceSec(devSec);
        st.setProAttendanceSec(proSec);
        st.setDevAttendancePct(devPct);
        st.setProAttendancePct(proPct);

        if (proSec == 0) {
            st.setStatus(SettlementStatus.NOT_ELIGIBLE);
            st.setNote("Professional no-show — developer to be refunded 100%");
            payment.setStatus(PaymentStatus.REFUND_PENDING);
            payments.save(payment);
            refundHistory.recordSystem(payment.getId(), devId, gross, "ORIGINAL",
                payment.getRazorpayPaymentId(),
                com.interviewace.refund.domain.RefundHistory.Status.INITIATED,
                "Professional no-show — 100% refund");
            notify(devId, "Refund on the way",
                "The professional didn't join your session — a full refund of ₹"
                + rupees(gross) + " is being processed.");
            notify(proId, "Session missed",
                "You didn't join session #" + sessionId + " — the developer is being refunded.");
        } else if (devSec == 0) {
            st.setStatus(SettlementStatus.PENDING_ADMIN_APPROVAL);
            st.setNote("Developer no-show — professional attended and is payable per policy");
        } else if (proPct < effMinAttendancePct || devPct < effMinAttendancePct) {
            st.setStatus(SettlementStatus.ON_HOLD);
            st.setNote("Attendance below " + effMinAttendancePct + "% threshold (dev " + devPct
                + "%, pro " + proPct + "%) — needs admin review");
        } else {
            st.setStatus(SettlementStatus.PENDING_ADMIN_APPROVAL);
        }
        settlements.save(st);

        if (st.getStatus() != SettlementStatus.NOT_ELIGIBLE) {
            notify(proId, "Settlement created",
                "₹" + rupees(net) + " (after " + effCommissionPct + "% platform fee) for session #"
                + sessionId + " is queued for payout approval.");
        }
        log.info("Settlement {} for session {}: gross={} commission={} net={} status={}",
            st.getId(), sessionId, gross, commission, net, st.getStatus());
    }

    /* ─────────────── refunds on cancellation ─────────────── */

    /**
     * A paid, not-yet-completed session was cancelled (by either party) —
     * developer gets 100% back. Manual in phase 1: payment goes REFUND_PENDING
     * and the admin executes the transfer (or refunds in the Razorpay
     * dashboard, whose webhook flips the status to REFUNDED).
     */
    public void onPaidSessionCancelled(Long sessionId, Long cancelledBy) {
        payments.findBySessionId(sessionId)
            .filter(p -> p.getStatus() == PaymentStatus.SUCCESS)
            .ifPresent(p -> {
                p.setStatus(PaymentStatus.REFUND_PENDING);
                payments.save(p);
                refundHistory.recordSystem(p.getId(), p.getPayerId(), p.getAmountPaise(), "ORIGINAL",
                    p.getRazorpayPaymentId(),
                    com.interviewace.refund.domain.RefundHistory.Status.INITIATED,
                    "Session cancelled at least 1 hour before start — 100% refund");
                notify(p.getPayerId(), "Refund on the way",
                    "Session #" + sessionId + " was cancelled — a full refund of ₹"
                    + rupees(p.getAmountPaise()) + " is being processed.");
            });
    }

    /* ─────────────── dispute ─────────────── */

    /**
     * Developer disputes a completed professional session within 48h. The
     * settlement goes ON_HOLD (money stays with the platform) until an admin
     * resolves it: approve → payout continues, reject+refund → developer repaid.
     */
    public void dispute(Long developerId, Long sessionId, String reason) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        if (s.getDeveloper() == null || !s.getDeveloper().getId().equals(developerId)) {
            throw ApiException.forbidden("Only the developer on this session can raise a dispute");
        }
        if (s.getSessionType() != SessionType.PROFESSIONAL || s.getStatus() != SessionStatus.COMPLETED) {
            throw ApiException.badRequest("Only completed professional sessions can be disputed");
        }
        if (s.getEndedAt() != null && Instant.now().isAfter(s.getEndedAt().plus(DISPUTE_WINDOW))) {
            throw ApiException.badRequest("The 48-hour dispute window for this session has closed");
        }
        Settlement st = settlements.findBySessionId(sessionId)
            .orElseThrow(() -> ApiException.notFound("Settlement"));
        if (st.getStatus() == SettlementStatus.PAID) {
            throw ApiException.badRequest("This session's payout is already settled — contact support");
        }
        st.setStatus(SettlementStatus.ON_HOLD);
        st.setNote(("Disputed by developer: " + (reason == null ? "" : reason)).trim());
        settlements.save(st);
        notify(st.getProfessionalId(), "Session disputed",
            "Session #" + sessionId + " was disputed — its payout is on hold while we review.");
    }

    /* ─────────────── admin actions ─────────────── */

    public SettlementDto approve(Long id) {
        Settlement st = load(id);
        requireStatus(st, SettlementStatus.PENDING_ADMIN_APPROVAL, SettlementStatus.ON_HOLD);
        st.setStatus(SettlementStatus.APPROVED);
        return toDto(settlements.save(st));
    }

    public SettlementDto hold(Long id, String note) {
        Settlement st = load(id);
        requireStatus(st, SettlementStatus.PENDING_ADMIN_APPROVAL, SettlementStatus.APPROVED);
        st.setStatus(SettlementStatus.ON_HOLD);
        if (note != null && !note.isBlank()) st.setNote(note.trim());
        return toDto(settlements.save(st));
    }

    /** Admin transferred the money manually; the UTR is the proof of payment. */
    public SettlementDto markPaid(Long id, String utr, String payoutMethod, String note) {
        Settlement st = load(id);
        requireStatus(st, SettlementStatus.APPROVED, SettlementStatus.PENDING_ADMIN_APPROVAL);
        if (utr == null || utr.isBlank()) {
            throw ApiException.badRequest("A transaction reference (UTR) is required to mark a settlement paid");
        }
        // Rejects anything outside the four supported rails, so a UTR can always
        // be reconciled against the right statement.
        PayoutMethod method = PayoutMethod.parse(payoutMethod);
        // Server-side enforcement — never trust the frontend badge: money can
        // only be marked paid against payout details an admin has verified.
        // Editing the details resets this flag, so a post-verification change
        // always blocks payouts until re-verified.
        boolean payoutVerified = proProfiles.findById(st.getProfessionalId())
            .map(p -> p.isPayoutVerified()).orElse(false);
        if (!payoutVerified) {
            throw ApiException.badRequest(
                "Payout details are not verified — verify the professional's payout details before paying");
        }
        String ref = utr.trim();
        // Friendly duplicate check; the DB UNIQUE(utr) constraint catches races.
        if (settlements.existsByUtrIgnoreCase(ref)) {
            throw ApiException.conflict("This UTR is already recorded on another settlement");
        }
        st.setStatus(SettlementStatus.PAID);
        st.setUtr(ref);
        st.setPayoutMethod(method);
        if (note != null && !note.isBlank()) st.setNote(note.trim());
        st.setPaidAt(Instant.now());
        Settlement saved = settlements.save(st);

        // Audited here rather than in the controller so the trail is written in
        // the same transaction as the payout itself — it cannot be bypassed by
        // another caller, and it never records a payout that rolled back.
        audit.log("SETTLEMENT_PAID", "settlement", saved.getId(),
            "₹" + exactRupees(saved.getNetPaise()) + " paid to professional #" + saved.getProfessionalId()
            + " for session #" + saved.getSessionId() + " via " + method.label()
            + " (UTR " + ref + ")"
            + (note == null || note.isBlank() ? "" : " — " + note.trim()));

        notifications.notify(st.getProfessionalId(), NotificationType.PAYMENT_RECEIVED,
            "Payout sent", "₹" + rupees(st.getNetPaise()) + " for session #" + st.getSessionId()
            + " was transferred via " + method.label() + " (ref " + st.getUtr() + ").", "/earnings");
        return toDto(saved);
    }

    /** Reject the settlement; optionally refund the developer. */
    public SettlementDto reject(Long id, boolean refund, String note) {
        Settlement st = load(id);
        if (st.getStatus() == SettlementStatus.PAID) {
            throw ApiException.badRequest("Already paid — a paid settlement can't be rejected");
        }
        st.setStatus(SettlementStatus.FAILED);
        if (note != null && !note.isBlank()) st.setNote(note.trim());
        if (refund) {
            payments.findById(st.getPaymentId()).ifPresent(p -> {
                if (p.getStatus() == PaymentStatus.SUCCESS) {
                    p.setStatus(PaymentStatus.REFUND_PENDING);
                    payments.save(p);
                    notify(st.getDeveloperId(), "Refund on the way",
                        "A full refund of ₹" + rupees(p.getAmountPaise())
                        + " for session #" + st.getSessionId() + " is being processed.");
                }
            });
        }
        notify(st.getProfessionalId(), "Settlement rejected",
            "The payout for session #" + st.getSessionId() + " was rejected"
            + (note == null || note.isBlank() ? "." : ": " + note.trim()));
        return toDto(settlements.save(st));
    }

    /* ─────────────── queries ─────────────── */

    /**
     * Admin settlement search: status bucket + free-text query (professional /
     * developer name, session id, UTR) + date and net-amount ranges, sortable
     * and paginated. Also backs the CSV/Excel export (same filters, larger page).
     */
    @Transactional(readOnly = true)
    public Map<String, Object> search(String status, String q, Instant from, Instant to,
                                      Long minNetPaise, Long maxNetPaise,
                                      String sort, String dir, int page, int size) {
        StringBuilder where = new StringBuilder(
            " FROM Settlement s, User pro, User dev "
            + " WHERE pro.id = s.professionalId AND dev.id = s.developerId ");
        Map<String, Object> params = new java.util.HashMap<>();

        switch (status == null ? "pending" : status.toLowerCase()) {
            case "all" -> { }
            case "paid" -> { where.append(" AND s.status = :st "); params.put("st", SettlementStatus.PAID); }
            case "hold" -> { where.append(" AND s.status = :st "); params.put("st", SettlementStatus.ON_HOLD); }
            case "rejected" -> { where.append(" AND s.status IN :sts ");
                params.put("sts", Set.of(SettlementStatus.FAILED, SettlementStatus.NOT_ELIGIBLE)); }
            case "refund" -> { // settlements whose payment entered the refund flow
                where.append(" AND EXISTS (SELECT p FROM Payment p WHERE p.id = s.paymentId AND p.status IN :pst) ");
                params.put("pst", Set.of(PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED)); }
            default -> { where.append(" AND s.status IN :sts ");
                params.put("sts", Set.of(SettlementStatus.PENDING_ADMIN_APPROVAL,
                    SettlementStatus.APPROVED, SettlementStatus.ON_HOLD)); }
        }
        if (q != null && !q.isBlank()) {
            String needle = q.trim();
            where.append(" AND (lower(pro.name) LIKE :q OR lower(dev.name) LIKE :q OR lower(s.utr) LIKE :q ");
            try {
                params.put("qid", Long.parseLong(needle));
                where.append(" OR s.sessionId = :qid ");
            } catch (NumberFormatException ignored) { /* not a session id */ }
            where.append(") ");
            params.put("q", "%" + needle.toLowerCase() + "%");
        }
        if (from != null) { where.append(" AND s.createdAt >= :from "); params.put("from", from); }
        if (to != null)   { where.append(" AND s.createdAt < :to ");    params.put("to", to); }
        if (minNetPaise != null) { where.append(" AND s.netPaise >= :minNet "); params.put("minNet", minNetPaise); }
        if (maxNetPaise != null) { where.append(" AND s.netPaise <= :maxNet "); params.put("maxNet", maxNetPaise); }

        // Sort fields are whitelisted — request params never reach the JPQL raw.
        String sortCol = switch (sort == null ? "created" : sort.toLowerCase()) {
            case "amount" -> "s.netPaise";
            case "gross" -> "s.grossPaise";
            case "status" -> "s.status";
            case "paid" -> "s.paidAt";
            default -> "s.createdAt";
        };
        String direction = "asc".equalsIgnoreCase(dir) ? "ASC" : "DESC";

        int pageSafe = Math.max(0, page);
        int sizeSafe = Math.min(Math.max(1, size), 5000);

        long total = ((Number) createQuery("SELECT COUNT(s)" + where, params).getSingleResult()).longValue();
        @SuppressWarnings("unchecked")
        List<Settlement> rows = createQuery(
                "SELECT s" + where + " ORDER BY " + sortCol + " " + direction + ", s.id DESC", params)
            .setFirstResult(pageSafe * sizeSafe)
            .setMaxResults(sizeSafe)
            .getResultList();

        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("content", toDtos(rows));
        out.put("totalElements", total);
        out.put("totalPages", (total + sizeSafe - 1) / sizeSafe);
        out.put("page", pageSafe);
        out.put("size", sizeSafe);
        return out;
    }

    private jakarta.persistence.Query createQuery(String jpql, Map<String, Object> params) {
        jakarta.persistence.Query query = em.createQuery(jpql);
        params.forEach(query::setParameter);
        return query;
    }

    @Transactional(readOnly = true)
    public List<SettlementDto> listForProfessional(Long professionalId) {
        return toDtos(settlements.findByProfessionalIdOrderByCreatedAtDesc(professionalId));
    }

    /** Admin-only: full detail including attendance intervals and payout destination. */
    @Transactional(readOnly = true)
    public SettlementDetailDto detail(Long id) {
        Settlement st = load(id);
        MockSession s = sessions.findById(st.getSessionId()).orElse(null);
        var intervals = attendance.intervals(st.getSessionId());
        var devIv = intervals.stream().filter(a -> a.getUserId().equals(st.getDeveloperId()))
            .map(a -> new SettlementDetailDto.AttendanceIntervalDto(a.getJoinedAt(), a.getLeftAt())).toList();
        var proIv = intervals.stream().filter(a -> a.getUserId().equals(st.getProfessionalId()))
            .map(a -> new SettlementDetailDto.AttendanceIntervalDto(a.getJoinedAt(), a.getLeftAt())).toList();
        var profile = proProfiles.findById(st.getProfessionalId()).orElse(null);
        var payout = profile == null ? null : new SettlementDetailDto.PayoutDetailsDto(
            profile.getPreferredPayoutMethod(), profile.getUpiId(),
            profile.getBankAccountNumber(), profile.getBankIfsc(),
            profile.getAccountHolderName(), profile.isPayoutVerified());
        return new SettlementDetailDto(
            toDto(st),
            s == null ? null : s.getScheduledAt(),
            s == null ? null : s.getStartedAt(),
            s == null ? null : s.getEndedAt(),
            devIv, proIv,
            st.getDevAttendanceSec(), st.getProAttendanceSec(),
            payout
        );
    }

    @Transactional(readOnly = true)
    public FinanceAnalyticsDto analytics() {
        LocalDate today = LocalDate.now(IST);
        Instant dayStart = today.atStartOfDay(IST).toInstant();
        Instant monthStart = YearMonth.now(IST).atDay(1).atStartOfDay(IST).toInstant();

        long todayRevenue = paymentSum(PaymentStatus.SUCCESS, dayStart);
        long monthRevenue = paymentSum(PaymentStatus.SUCCESS, monthStart);
        long pendingCount = settlements.countByStatus(SettlementStatus.PENDING_ADMIN_APPROVAL)
            + settlements.countByStatus(SettlementStatus.APPROVED)
            + settlements.countByStatus(SettlementStatus.ON_HOLD);
        long pendingNet = settlements.sumNetByStatusIn(UNPAID);
        long paidCount = settlements.countByStatus(SettlementStatus.PAID);
        long paidNet = settlements.sumNetByStatusIn(Set.of(SettlementStatus.PAID));
        long commission = settlements.sumCommissionByStatus(SettlementStatus.PAID);
        Object[] refPending = paymentCountSum(PaymentStatus.REFUND_PENDING);
        Object[] refunded = paymentCountSum(PaymentStatus.REFUNDED);
        long noShows = settlements.countByStatus(SettlementStatus.NOT_ELIGIBLE);
        long completedPro = sessionCount(SessionStatus.COMPLETED);
        long cancelledPro = sessionCount(SessionStatus.CANCELLED);

        return new FinanceAnalyticsDto(
            todayRevenue, monthRevenue,
            pendingCount, pendingNet,
            paidCount, paidNet, commission,
            ((Number) refPending[0]).longValue(), ((Number) refPending[1]).longValue(),
            ((Number) refunded[0]).longValue(), ((Number) refunded[1]).longValue(),
            noShows, completedPro, cancelledPro
        );
    }

    /* ─────────────── helpers ─────────────── */

    private long paymentSum(PaymentStatus status, Instant since) {
        return ((Number) em.createQuery(
                "SELECT COALESCE(SUM(p.amountPaise), 0) FROM Payment p WHERE p.status = :st AND p.updatedAt >= :since")
            .setParameter("st", status).setParameter("since", since).getSingleResult()).longValue();
    }

    private Object[] paymentCountSum(PaymentStatus status) {
        return (Object[]) em.createQuery(
                "SELECT COUNT(p), COALESCE(SUM(p.amountPaise), 0) FROM Payment p WHERE p.status = :st")
            .setParameter("st", status).getSingleResult();
    }

    private long sessionCount(SessionStatus status) {
        return ((Number) em.createQuery(
                "SELECT COUNT(s) FROM MockSession s WHERE s.sessionType = :type AND s.status = :st")
            .setParameter("type", SessionType.PROFESSIONAL).setParameter("st", status).getSingleResult()).longValue();
    }

    private Settlement load(Long id) {
        return settlements.findById(id).orElseThrow(() -> ApiException.notFound("Settlement"));
    }

    private static void requireStatus(Settlement st, SettlementStatus... allowed) {
        for (SettlementStatus a : allowed) if (st.getStatus() == a) return;
        throw ApiException.badRequest("Settlement is " + st.getStatus() + " — action not allowed");
    }

    private void notify(Long userId, String title, String body) {
        notifications.notify(userId, NotificationType.SYSTEM, title, body, "/sessions");
    }

    private static long rupees(long paise) { return Math.round(paise / 100.0); }

    /**
     * Exact rupees-and-paise, for records that get reconciled against a bank
     * statement. {@link #rupees} rounds, which is fine for a notification but
     * would make an audit entry disagree with the amount actually transferred.
     */
    private static String exactRupees(long paise) {
        return String.format("%d.%02d", paise / 100, Math.abs(paise % 100));
    }

    private SettlementDto toDto(Settlement st) {
        return toDtos(List.of(st)).get(0);
    }

    private List<SettlementDto> toDtos(List<Settlement> rows) {
        Set<Long> userIds = rows.stream()
            .flatMap(s -> java.util.stream.Stream.of(s.getProfessionalId(), s.getDeveloperId()))
            .collect(Collectors.toSet());
        Map<Long, User> userById = users.findAllById(userIds).stream()
            .collect(Collectors.toMap(User::getId, u -> u));
        List<Long> sessionIds = rows.stream().map(Settlement::getSessionId).toList();
        Map<Long, MockSession> sessionById = sessions.findAllById(sessionIds).stream()
            .collect(Collectors.toMap(MockSession::getId, s -> s));
        return rows.stream().map(st -> {
            User pro = userById.get(st.getProfessionalId());
            User dev = userById.get(st.getDeveloperId());
            MockSession s = sessionById.get(st.getSessionId());
            return SettlementDto.of(st,
                pro == null ? "Professional" : pro.getName(),
                dev == null ? "Developer" : dev.getName(),
                s == null ? null : s.getDomain(),
                s == null ? null : s.getDurationMin());
        }).toList();
    }
}
