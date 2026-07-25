package com.interviewace.admin.payments;

import com.interviewace.refund.dto.RefundDtos.RefundDetailsDto;
import com.interviewace.refund.dto.RefundDtos.RefundHistoryDto;

import java.time.Instant;
import java.util.List;

/** DTOs for the admin Payments &amp; Refunds console. */
public final class AdminPaymentDtos {

    private AdminPaymentDtos() {}

    /** One row in the payments table. Fee/payout are null until a settlement exists. */
    public record PaymentRow(
        Long paymentId,
        String razorpayPaymentId,
        Long bookingId,
        Long sessionId,
        String candidateName,
        String professionalName,
        String domain,
        Long amountPaise,
        Long platformFeePaise,
        Long professionalPayoutPaise,
        String paymentMethod,
        Instant paymentAt,
        String paymentStatus,
        String sessionStatus,
        String refundStatus,
        /** Fine-grained refund workflow state — see {@code RefundState}. */
        String refundState
    ) {}

    public record Party(Long userId, String name, String email, String phone) {}

    public record AttendanceInfo(Instant joinedAt, Instant leftAt, Integer attendancePct, Integer attendanceSec) {}

    public record TimelineEvent(String name, Instant at, String actor, String status, String note) {}

    public record RefundRecommendation(boolean eligible, Long amountPaise, String reason) {}

    /** Full payment details for the admin details page. */
    public record PaymentDetail(
        // payment
        Long paymentId,
        String razorpayPaymentId,
        String razorpayOrderId,
        Long bookingId,
        Long sessionId,
        Long amountPaise,
        Long platformFeePaise,
        Long professionalPayoutPaise,
        String paymentMethod,
        Instant paymentAt,
        String paymentStatus,
        // parties
        Party candidate,
        Party professional,
        // interview
        Instant scheduledAt,
        Integer durationMin,
        String domain,
        String sessionStatus,
        Instant startedAt,
        Instant endedAt,
        // attendance
        AttendanceInfo candidateAttendance,
        AttendanceInfo professionalAttendance,
        // refund
        String refundStatus,
        /** Fine-grained refund workflow state — drives the console's actions. */
        String refundState,
        String providerRefundId,
        String refundReasonCode,
        String refundNotes,
        /** Why the automatic refund could not complete, when applicable. */
        String refundFailureReason,
        Instant refundInitiatedAt,
        Instant refundCompletedAt,
        /** Whether the candidate has a usable payout destination on file. */
        boolean candidateHasRefundDestination,
        RefundRecommendation recommendation,
        List<RefundHistoryDto> refundHistory,
        RefundDetailsDto candidateRefundDetails,   // masked
        // timeline
        List<TimelineEvent> timeline
    ) {}
}
