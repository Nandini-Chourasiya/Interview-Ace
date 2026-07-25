package com.interviewace.admin.payments;

import com.interviewace.admin.payments.AdminPaymentDtos.*;
import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.attendance.AttendanceService;
import com.interviewace.attendance.domain.SessionAttendance;
import com.interviewace.common.ApiException;
import com.interviewace.payment.PaymentRepository;
import com.interviewace.payment.domain.Payment;
import com.interviewace.payment.domain.PaymentStatus;
import com.interviewace.refund.RefundDetailsService;
import com.interviewace.refund.RefundHistoryService;
import com.interviewace.session.SessionRequestRepository;
import com.interviewace.session.domain.RequestStatus;
import com.interviewace.session.domain.SessionRequest;
import com.interviewace.settlement.SettlementRepository;
import com.interviewace.settlement.domain.Settlement;
import com.interviewace.settlement.domain.SettlementStatus;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * Read models + refund actions for the admin Payments &amp; Refunds console.
 * Reuses Payment, MockSession, Settlement, Attendance, SessionRequest, refund
 * history/details and audit — it does not duplicate any of them. The list is a
 * single paginated native query (payment ⨝ session ⨝ users ⨝ settlement).
 */
@Service
@Transactional(readOnly = true)
public class AdminPaymentService {

    private final EntityManager em;
    private final PaymentRepository payments;
    private final MockSessionRepository sessions;
    private final UserRepository users;
    private final SettlementRepository settlements;
    private final SessionRequestRepository requests;
    private final DeveloperProfileRepository devProfiles;
    private final AttendanceService attendance;
    private final RefundHistoryService refundHistory;
    private final RefundDetailsService refundDetails;
    private final com.interviewace.payment.service.PaymentService paymentService;

    public AdminPaymentService(EntityManager em, PaymentRepository payments, MockSessionRepository sessions,
                               UserRepository users, SettlementRepository settlements,
                               SessionRequestRepository requests, DeveloperProfileRepository devProfiles,
                               AttendanceService attendance, RefundHistoryService refundHistory,
                               RefundDetailsService refundDetails,
                               com.interviewace.payment.service.PaymentService paymentService) {
        this.em = em;
        this.payments = payments;
        this.sessions = sessions;
        this.users = users;
        this.settlements = settlements;
        this.requests = requests;
        this.devProfiles = devProfiles;
        this.attendance = attendance;
        this.refundHistory = refundHistory;
        this.refundDetails = refundDetails;
        this.paymentService = paymentService;
    }

    /* ─────────────── list (search / filter / sort / paginate) ─────────────── */

    public Page<PaymentRow> list(String q, String paymentStatus, String refundStatus,
                                 String sessionStatus, Instant from, Instant to, String sort, Pageable pageable) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        Map<String, Object> params = new HashMap<>();

        if (q != null && !q.isBlank()) {
            where.append(" AND (LOWER(dev.name) LIKE :like OR LOWER(pro.name) LIKE :like "
                + "OR CAST(p.id AS VARCHAR) = :q OR CAST(p.session_id AS VARCHAR) = :q "
                + "OR CAST(s.request_id AS VARCHAR) = :q) ");
            params.put("like", "%" + q.trim().toLowerCase() + "%");
            params.put("q", q.trim());
        }
        if (notBlank(paymentStatus)) { where.append(" AND p.status = :pstatus "); params.put("pstatus", paymentStatus.trim()); }
        if (notBlank(refundStatus)) {
            if (refundStatus.equalsIgnoreCase("NONE")) {
                where.append(" AND p.status NOT IN ('REFUND_PENDING','REFUNDED') ");
            } else {
                where.append(" AND p.status = :rstatus "); params.put("rstatus", refundStatus.trim());
            }
        }
        if (notBlank(sessionStatus)) { where.append(" AND s.status = :sstatus "); params.put("sstatus", sessionStatus.trim()); }
        if (from != null) { where.append(" AND p.created_at >= :from "); params.put("from", from); }
        if (to != null) { where.append(" AND p.created_at <= :to "); params.put("to", to); }

        String from_ = " FROM payment p JOIN mock_session s ON s.id = p.session_id "
            + " LEFT JOIN users dev ON dev.id = p.payer_id "
            + " LEFT JOIN users pro ON pro.id = p.payee_id "
            + " LEFT JOIN settlement st ON st.session_id = p.session_id ";

        Query countQ = em.createNativeQuery("SELECT COUNT(*) " + from_ + where);
        params.forEach(countQ::setParameter);
        long total = ((Number) countQ.getSingleResult()).longValue();

        String select = "SELECT p.id, p.razorpay_payment_id, s.request_id, p.session_id, "
            + "dev.name, pro.name, s.domain, p.amount_paise, st.commission_paise, st.net_paise, "
            + "p.payment_method, COALESCE(p.paid_at, p.created_at), p.status, s.status, p.refund_state ";
        Query dataQ = em.createNativeQuery(select + from_ + where + orderBy(sort));
        params.forEach(dataQ::setParameter);
        dataQ.setFirstResult((int) pageable.getOffset());
        dataQ.setMaxResults(pageable.getPageSize());

        @SuppressWarnings("unchecked")
        List<Object[]> rows = dataQ.getResultList();
        List<PaymentRow> content = new ArrayList<>(rows.size());
        for (Object[] r : rows) {
            String pstatus = str(r[12]);
            content.add(new PaymentRow(
                lng(r[0]), str(r[1]), lng(r[2]), lng(r[3]),
                str(r[4]), str(r[5]), str(r[6]), lng(r[7]), lng(r[8]), lng(r[9]),
                str(r[10]), inst(r[11]), pstatus, str(r[13]), refundStatusOf(pstatus),
                refundStateOf(str(r[14]), pstatus)));
        }
        return new PageImpl<>(content, pageable, total);
    }

    private static String orderBy(String sort) {
        return switch (sort == null ? "" : sort) {
            case "oldest"  -> " ORDER BY p.created_at ASC ";
            case "highest" -> " ORDER BY p.amount_paise DESC, p.created_at DESC ";
            case "lowest"  -> " ORDER BY p.amount_paise ASC, p.created_at DESC ";
            default        -> " ORDER BY p.created_at DESC "; // latest
        };
    }

    /* ─────────────── detail ─────────────── */

    public PaymentDetail detail(Long paymentId) {
        Payment p = payments.findById(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        MockSession s = p.getSessionId() == null ? null : sessions.findById(p.getSessionId()).orElse(null);
        User dev = user(p.getPayerId());
        User pro = user(p.getPayeeId());
        Settlement st = p.getSessionId() == null ? null
            : settlements.findBySessionId(p.getSessionId()).orElse(null);
        SessionRequest req = s == null || s.getRequestId() == null ? null
            : requests.findById(s.getRequestId()).orElse(null);
        int durationMin = s == null || s.getDurationMin() == null ? 45 : s.getDurationMin();

        Party candidate = party(dev, devProfiles.findById(p.getPayerId()).map(dp -> dp.getPhone()).orElse(null));
        Party professional = party(pro, null); // professionals have no stored phone → "-"

        AttendanceInfo devAtt = s == null ? empty() : attendanceInfo(s, p.getPayerId(), st, durationMin, true);
        AttendanceInfo proAtt = s == null ? empty() : attendanceInfo(s, p.getPayeeId(), st, durationMin, false);

        Long fee = st == null ? null : st.getCommissionPaise();
        Long payout = st == null ? null : st.getNetPaise();
        var candidateRefundDetails = refundDetails.adminMasked(p.getPayerId());

        return new PaymentDetail(
            p.getId(), p.getRazorpayPaymentId(), p.getRazorpayOrderId(),
            s == null ? null : s.getRequestId(), p.getSessionId(),
            p.getAmountPaise(), fee, payout, p.getPaymentMethod(),
            p.getPaidAt() != null ? p.getPaidAt() : p.getCreatedAt(), p.getStatus().name(),
            candidate, professional,
            s == null ? null : s.getScheduledAt(), s == null ? null : s.getDurationMin(),
            s == null ? null : s.getDomain(), s == null ? null : s.getStatus().name(),
            s == null ? null : s.getStartedAt(), s == null ? null : s.getEndedAt(),
            devAtt, proAtt,
            refundStatusOf(p.getStatus().name()),
            p.effectiveRefundState().name(),
            p.getRazorpayRefundId(),
            p.getRefundReasonCode() == null ? null : p.getRefundReasonCode().name(),
            p.getRefundNotes(),
            p.getRefundFailureReason(),
            p.getRefundInitiatedAt(),
            p.getRefundCompletedAt(),
            candidateRefundDetails.configured(),
            recommend(p, s, st),
            refundHistory.forPayment(p.getId()),
            candidateRefundDetails,
            timeline(p, s, req, st));
    }

    /* ─────────────── refund recommendation (reuses the live policy) ─────────────── */

    private RefundRecommendation recommend(Payment p, MockSession s, Settlement st) {
        long amount = p.getAmountPaise() == null ? 0 : p.getAmountPaise();
        String ps = p.getStatus().name();
        if (ps.equals("REFUNDED")) return new RefundRecommendation(true, amount, "Refund already processed.");
        if (ps.equals("REFUND_PENDING")) {
            String note = st != null && st.getNote() != null ? st.getNote() : "auto-flagged per refund policy";
            return new RefundRecommendation(true, amount, "Refund pending — " + note + ".");
        }
        if (!ps.equals("SUCCESS")) {
            return new RefundRecommendation(false, amount, "Payment is not in a refundable state (" + ps + ").");
        }
        String ss = s == null ? "UNKNOWN" : s.getStatus().name();
        return switch (ss) {
            case "ABANDONED" -> new RefundRecommendation(false, amount,
                "Not eligible — session expired (candidate did not join within the valid window).");
            case "CANCELLED" -> new RefundRecommendation(false, amount,
                "Not eligible — cancelled less than 1 hour before start (payment retained per policy).");
            case "COMPLETED" -> (st != null && st.getStatus() == SettlementStatus.NOT_ELIGIBLE)
                ? new RefundRecommendation(true, amount, "Eligible — professional did not join the interview.")
                : new RefundRecommendation(false, amount, "Not eligible — the interview was conducted.");
            case "SCHEDULED", "IN_PROGRESS" -> new RefundRecommendation(false, amount,
                "Session not completed — refund applies only under the cancellation (≥1h before) or professional no-show policy. Admin may override.");
            default -> new RefundRecommendation(false, amount, "Not eligible under the current policy.");
        };
    }

    /* ─────────────── timeline (chronological, oldest → newest) ─────────────── */

    private List<TimelineEvent> timeline(Payment p, MockSession s, SessionRequest req, Settlement st) {
        List<TimelineEvent> ev = new ArrayList<>();
        if (req != null) {
            add(ev, "Booking Request Created", req.getCreatedAt(), "Candidate", "Completed", null);
            if (req.getStatus() == RequestStatus.ACCEPTED)
                add(ev, "Professional Accepted Booking", req.getDecidedAt(), "Professional", "Completed", null);
            else if (req.getStatus() == RequestStatus.REJECTED)
                add(ev, "Professional Rejected Booking", req.getDecidedAt(), "Professional", "Rejected", null);
            else if (req.getStatus() == RequestStatus.CANCELLED)
                add(ev, "Booking Cancelled", req.getDecidedAt(), "Candidate", "Cancelled", null);
        }
        add(ev, "Payment Initiated", p.getCreatedAt(), "Candidate", "Completed", null);
        boolean succeeded = EnumSet.of(PaymentStatus.SUCCESS, PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED)
            .contains(p.getStatus());
        if (p.getStatus() == PaymentStatus.FAILED) {
            add(ev, "Payment Failed", p.getUpdatedAt(), "Candidate", "Failed", null);
        }
        if (succeeded) {
            // Exact success time when captured (paid_at); fall back only for
            // legacy rows created before paid_at existed.
            Instant successAt = p.getPaidAt() != null ? p.getPaidAt()
                : (p.getStatus() == PaymentStatus.SUCCESS ? p.getUpdatedAt() : p.getCreatedAt());
            add(ev, "Payment Successful", successAt, "Candidate", "Completed", null);
            add(ev, "Booking Confirmation Email Sent", successAt, "System", "Sent", null);
        }
        if (s != null) {
            if (s.isReminderSent() && s.getScheduledAt() != null)
                add(ev, "Reminder Email Sent", s.getScheduledAt().minusSeconds(600), "System", "Sent", "~10 minutes before start");
            // Join events from real attendance
            firstJoin(s, s.getDeveloper() == null ? null : s.getDeveloper().getId())
                .ifPresent(t -> add(ev, "Candidate Joined Interview", t, "Candidate", "Completed", null));
            firstJoin(s, s.getProfessional() == null ? null : s.getProfessional().getId())
                .ifPresent(t -> add(ev, "Professional Joined Interview", t, "Professional", "Completed", null));
            if (s.getStartedAt() != null)
                add(ev, "Interview Started", s.getStartedAt(), "System", "Completed", null);
            String ss = s.getStatus().name();
            if (ss.equals("COMPLETED") && s.getEndedAt() != null)
                add(ev, "Interview Completed", s.getEndedAt(), "System", "Completed", null);
            if (ss.equals("ABANDONED") && s.getEndedAt() != null)
                add(ev, "Interview Expired", s.getEndedAt(), "System", "Expired", "Not joined within the valid window");
        }
        // Refund lifecycle from the history table. Only events that actually
        // happened appear — nothing is synthesised for states never reached.
        for (var h : refundHistory.forPayment(p.getId())) {
            String name = switch (h.status()) {
                case "INITIATED"         -> "MANUAL".equals(h.method()) ? "Refund Issued (manual)" : "Refund Approved";
                case "PROCESSING"        -> "Refund Processing";
                case "COMPLETED"         -> "MANUAL".equals(h.method()) || "UPI".equals(h.method())
                                            || "NEFT".equals(h.method()) || "IMPS".equals(h.method())
                                            || "BANK".equals(h.method())
                                            ? "Manual Refund Completed" : "Refund Completed";
                case "FAILED"            -> "Refund Failed";
                case "AWAITING_DETAILS"  -> "Manual Refund Requested";
                case "DETAILS_SUBMITTED" -> "Refund Details Submitted";
                case "REJECTED"          -> "Refund Rejected";
                default                  -> "Refund " + h.status();
            };
            String actor = h.adminEmail() != null ? "Administrator" : "System";
            add(ev, name, h.createdAt(), actor, h.status(), h.reason());
        }
        ev.sort(Comparator.comparing(TimelineEvent::at, Comparator.nullsLast(Comparator.naturalOrder())));
        return ev;
    }

    /* ─────────────── refund actions (delegate to PaymentService, reused) ─────────────── */

    @Transactional
    public com.interviewace.payment.dto.RefundDto issueRefund(
            Long paymentId, com.interviewace.payment.domain.RefundReasonCode code, String notes) {
        return paymentService.adminIssueRefund(paymentId, code, notes);
    }

    /** Send an approved refund to the payment provider (original payment method). */
    @Transactional
    public com.interviewace.payment.dto.RefundDto processRefund(Long paymentId) {
        return paymentService.adminProcessRefund(paymentId);
    }

    /** Move an approved refund onto the manual transfer path. */
    @Transactional
    public com.interviewace.payment.dto.RefundDto manualFallback(Long paymentId, String reason) {
        return paymentService.adminManualFallback(paymentId, reason);
    }

    /** Record a manual refund transfer made outside the platform. */
    @Transactional
    public com.interviewace.payment.dto.RefundDto completeManualRefund(
            Long paymentId, String method, String utr, String notes) {
        return paymentService.markRefunded(paymentId, method, utr, notes);
    }

    @Transactional
    public com.interviewace.payment.dto.RefundDto rejectRefund(Long paymentId, String reason) {
        return paymentService.adminRejectRefund(paymentId, reason);
    }

    /** Audited reveal of the candidate's (payer's) full refund destination. */
    @Transactional
    public com.interviewace.refund.dto.RefundDtos.RefundDetailsRevealDto revealCandidateRefundDetails(Long paymentId) {
        Payment p = payments.findById(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        return refundDetails.adminReveal(p.getPayerId());
    }

    /* ─────────────── helpers ─────────────── */

    private Optional<Instant> firstJoin(MockSession s, Long userId) {
        if (userId == null) return Optional.empty();
        return attendance.intervals(s.getId()).stream()
            .filter(a -> userId.equals(a.getUserId()))
            .map(SessionAttendance::getJoinedAt)
            .filter(Objects::nonNull)
            .min(Comparator.naturalOrder());
    }

    private AttendanceInfo attendanceInfo(MockSession s, Long userId, Settlement st, int durationMin, boolean isDev) {
        List<SessionAttendance> rows = attendance.intervals(s.getId()).stream()
            .filter(a -> userId != null && userId.equals(a.getUserId())).toList();
        Integer pctFromSt = st == null ? null : (isDev ? st.getDevAttendancePct() : st.getProAttendancePct());
        int sec = userId == null ? 0 : attendance.attendedSeconds(s.getId(), userId, s.getEndedAt());
        if (rows.isEmpty()) {
            return new AttendanceInfo(null, null, pctFromSt == null ? 0 : pctFromSt, sec);
        }
        Instant joined = rows.stream().map(SessionAttendance::getJoinedAt)
            .filter(Objects::nonNull).min(Comparator.naturalOrder()).orElse(null);
        Instant left = rows.stream()
            .map(a -> a.getLeftAt() != null ? a.getLeftAt() : a.getLastSeenAt())
            .filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
        int pct = pctFromSt != null ? pctFromSt
            : (durationMin > 0 ? Math.min(100, Math.round(sec * 100f / (durationMin * 60))) : 0);
        return new AttendanceInfo(joined, left, pct, sec);
    }

    private static AttendanceInfo empty() { return new AttendanceInfo(null, null, 0, 0); }

    private User user(Long id) { return id == null ? null : users.findById(id).orElse(null); }

    private static Party party(User u, String phone) {
        if (u == null) return new Party(null, "—", null, null);
        return new Party(u.getId(), u.getName(), u.getEmail(), phone == null ? "—" : phone);
    }

    private static void add(List<TimelineEvent> ev, String name, Instant at, String actor, String status, String note) {
        if (at == null) return;
        ev.add(new TimelineEvent(name, at, actor, status, note));
    }

    private static String refundStatusOf(String paymentStatus) {
        return switch (paymentStatus) {
            case "REFUND_PENDING" -> "REFUND_PENDING";
            case "REFUNDED" -> "REFUNDED";
            default -> "NONE";
        };
    }

    /**
     * Mirrors {@link Payment#effectiveRefundState()} for the native list query,
     * where refund_state is null on rows the settlement/cancellation paths wrote.
     */
    private static String refundStateOf(String refundState, String paymentStatus) {
        if (refundState != null && !refundState.isBlank()) return refundState;
        return switch (paymentStatus) {
            case "REFUNDED" -> "COMPLETED";
            case "REFUND_PENDING" -> "APPROVED";
            default -> "NONE";
        };
    }

    private static boolean notBlank(String s) { return s != null && !s.isBlank(); }
    private static String str(Object o) { return o == null ? null : o.toString(); }
    private static Long lng(Object o) { return o == null ? null : ((Number) o).longValue(); }
    private static Instant inst(Object o) {
        if (o == null) return null;
        if (o instanceof Instant i) return i;
        if (o instanceof java.sql.Timestamp t) return t.toInstant();
        if (o instanceof java.time.OffsetDateTime odt) return odt.toInstant();
        if (o instanceof java.time.LocalDateTime ldt) return ldt.toInstant(java.time.ZoneOffset.UTC);
        return null;
    }
}
