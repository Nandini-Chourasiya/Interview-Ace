package com.interviewace.common.mail;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Mobile-friendly, inline-styled HTML email templates (email clients strip
 * &lt;style&gt; and external CSS, so everything is inlined and table-based).
 * Pure/stateless — callers pass all data (including the absolute app URL for
 * links), so this has no Spring or config dependency.
 */
public final class EmailTemplates {

    private EmailTemplates() {}

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter DATE_FMT =
        DateTimeFormatter.ofPattern("EEEE, d MMMM uuuu").withZone(IST);
    private static final DateTimeFormatter TIME_FMT =
        DateTimeFormatter.ofPattern("h:mm a 'IST'").withZone(IST);

    private static final String BRAND = "#178a5a";
    private static final String INK = "#0a0a0a";
    private static final String MUTED = "#6b6b67";
    private static final String LINE = "#e4e3dc";
    private static final String SUPPORT = "support@interviewace.app";

    /** Booking confirmation — sent to the candidate once payment succeeds. */
    public static String bookingConfirmation(String candidateName, String proName,
                                             Instant scheduledAt, Integer durationMin, String domain,
                                             Long bookingId, Long sessionId,
                                             Long amountPaise, String paymentRef, String joinUrl) {
        String rows =
              detailRow("Interviewer", esc(proName))
            + detailRow("Date", scheduledAt == null ? "—" : DATE_FMT.format(scheduledAt))
            + detailRow("Time", scheduledAt == null ? "—" : TIME_FMT.format(scheduledAt))
            + detailRow("Duration", (durationMin == null ? 45 : durationMin) + " minutes")
            + detailRow("Topic", esc(domain == null ? "General" : domain))
            + detailRow("Booking ID", bookingId == null ? "—" : "#" + bookingId)
            + detailRow("Session ID", sessionId == null ? "—" : "#" + sessionId)
            + detailRow("Amount paid", amountPaise == null ? "—" : "₹" + (amountPaise / 100))
            + detailRow("Payment ref", esc(paymentRef == null ? "—" : paymentRef));

        String body =
              "<p style=\"margin:0 0 16px;font-size:16px;color:" + INK + ";\">Hi " + esc(candidateName) + ",</p>"
            + "<p style=\"margin:0 0 20px;font-size:14px;line-height:1.6;color:" + MUTED + ";\">"
            + "Your interview is booked and your payment is confirmed. Here are the details:</p>"
            + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" "
            + "style=\"border:1px solid " + LINE + ";border-radius:12px;border-collapse:separate;overflow:hidden;\">"
            + rows + "</table>"
            + ctaButton("Open My Sessions", joinUrl)
            + "<p style=\"margin:20px 0 0;font-size:13px;line-height:1.6;color:" + MUTED + ";\">"
            + "You can join from <strong>My Sessions</strong> at the scheduled time. Please test your camera and "
            + "microphone beforehand and join a few minutes early.</p>";
        return shell("Booking confirmed", body);
    }

    /** 10-minutes-before reminder — sent to the candidate. */
    public static String reminder(String candidateName, String proName,
                                  Instant scheduledAt, String joinUrl) {
        String time = scheduledAt == null ? "shortly" : TIME_FMT.format(scheduledAt);
        String body =
              "<p style=\"margin:0 0 16px;font-size:16px;color:" + INK + ";\">Hi " + esc(candidateName) + ",</p>"
            + "<p style=\"margin:0 0 8px;font-size:14px;line-height:1.6;color:" + INK + ";\">"
            + "Your interview with <strong>" + esc(proName) + "</strong> starts at <strong>" + time
            + "</strong> — about <strong>10 minutes</strong> from now.</p>"
            + ctaButton("Join Interview", joinUrl)
            + "<p style=\"margin:20px 0 0;font-size:13px;line-height:1.6;color:" + MUTED + ";\">Before you join:</p>"
            + "<ul style=\"margin:8px 0 0;padding-left:20px;font-size:13px;line-height:1.7;color:" + MUTED + ";\">"
            + "<li>Test your camera and microphone.</li>"
            + "<li>Use a supported, up-to-date browser on a stable connection.</li>"
            + "<li>Join a few minutes early so you're ready on time.</li>"
            + "</ul>";
        return shell("Your interview starts in 10 minutes", body);
    }

    /* ─────────────── refund lifecycle ─────────────── */

    /** Refund approved — money not moved yet. */
    public static String refundApproved(String candidateName, Long amountPaise, Long sessionId,
                                        String reference, String appUrl) {
        String body = greeting(candidateName)
            + para("Your refund has been approved. We'll return it to the payment method you "
                 + "originally paid with — you don't need to do anything.")
            + refundTable(amountPaise, sessionId, reference, "Approved")
            + ctaButton("Track your refund", appUrl)
            + note("Refunds usually reach your account within 5–7 business days once processed.");
        return shell("Your refund has been approved", body);
    }

    /** Refund handed to the payment provider, awaiting confirmation. */
    public static String refundProcessing(String candidateName, Long amountPaise, Long sessionId,
                                          String reference, String appUrl) {
        String body = greeting(candidateName)
            + para("Your refund is on its way back to your original payment method. We'll email you "
                 + "again as soon as it's confirmed.")
            + refundTable(amountPaise, sessionId, reference, "Processing")
            + ctaButton("Track your refund", appUrl)
            + note("Depending on your bank or card issuer this usually takes 5–7 business days.");
        return shell("Your refund is being processed", body);
    }

    /** Refund confirmed — terminal, good outcome. */
    public static String refundCompleted(String candidateName, Long amountPaise, Long sessionId,
                                         String reference, String method, String appUrl) {
        String how = method == null || method.isBlank() || "ORIGINAL".equalsIgnoreCase(method)
            ? "your original payment method"
            : "your " + esc(method.toLowerCase()) + " destination";
        String body = greeting(candidateName)
            + para("Your refund has been processed and sent to " + how + ".")
            + refundTable(amountPaise, sessionId, reference, "Completed")
            + ctaButton("View refund details", appUrl)
            + note("If it hasn't appeared within 7 business days, reply to this email with the "
                 + "refund reference above and we'll chase it for you.");
        return shell("Your refund has been completed", body);
    }

    /**
     * The automatic refund failed and we now need a payout destination. This is
     * the only email that ever asks a candidate for financial details.
     */
    public static String refundActionRequired(String candidateName, Long amountPaise, Long sessionId,
                                              String reference, String appUrl) {
        String body = greeting(candidateName)
            + para("We tried to return your refund to the payment method you originally paid with, "
                 + "but it couldn't be completed — this usually happens when the original card or "
                 + "account is no longer able to receive money.")
            + para("<strong>Your refund is safe.</strong> To release it, please add a refund "
                 + "destination — a UPI ID, or a bank account with its IFSC code.")
            + refundTable(amountPaise, sessionId, reference, "Action required")
            + ctaButton("Add refund details", appUrl)
            + note("We'll only ever use these details to send you this refund, and they're stored "
                 + "encrypted. We will never ask you for a password, OTP, card number or PIN.");
        return shell("Action required: we need your refund details", body);
    }

    /** Automatic refund failed but we already hold a payout destination. */
    public static String refundManualPending(String candidateName, Long amountPaise, Long sessionId,
                                             String reference, String appUrl) {
        String body = greeting(candidateName)
            + para("We couldn't return your refund to your original payment method, so we'll "
                 + "transfer it to the refund destination you already have saved. You don't need "
                 + "to do anything.")
            + refundTable(amountPaise, sessionId, reference, "Manual transfer in progress")
            + ctaButton("Track your refund", appUrl);
        return shell("Your refund is being transferred", body);
    }

    /** Internal alert so an administrator learns about a failure without polling the console. */
    public static String refundFailedAdminAlert(Long paymentId, Long sessionId, Long amountPaise,
                                                String candidateName, String reason,
                                                boolean awaitingCandidate, String adminUrl) {
        String rows =
              detailRow("Payment", paymentId == null ? "—" : "#" + paymentId)
            + detailRow("Session", sessionId == null ? "—" : "#" + sessionId)
            + detailRow("Candidate", esc(candidateName))
            + detailRow("Amount", amountPaise == null ? "—" : "₹" + (amountPaise / 100))
            + detailRow("Provider reason", esc(reason))
            + detailRow("Next step", awaitingCandidate
                ? "Waiting for the candidate to submit refund details"
                : "Ready for a manual transfer — candidate details already on file");
        String body =
              para("An automatic refund could not be completed. The refund has been moved to the "
                 + "manual fallback workflow and the candidate has been notified.")
            + table(rows)
            + ctaButton("Open admin console", adminUrl);
        return shell("Automatic refund failed", body);
    }

    /* ─────────────── building blocks ─────────────── */

    private static String greeting(String name) {
        return "<p style=\"margin:0 0 16px;font-size:16px;color:" + INK + ";\">Hi " + esc(name) + ",</p>";
    }

    private static String para(String htmlSafeBody) {
        return "<p style=\"margin:0 0 16px;font-size:14px;line-height:1.6;color:" + MUTED + ";\">"
            + htmlSafeBody + "</p>";
    }

    private static String note(String text) {
        return "<p style=\"margin:20px 0 0;font-size:13px;line-height:1.6;color:" + MUTED + ";\">"
            + text + "</p>";
    }

    private static String table(String rows) {
        return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" "
            + "style=\"border:1px solid " + LINE + ";border-radius:12px;border-collapse:separate;overflow:hidden;\">"
            + rows + "</table>";
    }

    private static String refundTable(Long amountPaise, Long sessionId, String reference, String status) {
        return table(
              detailRow("Refund amount", amountPaise == null ? "—" : "₹" + (amountPaise / 100))
            + detailRow("Session", sessionId == null ? "—" : "#" + sessionId)
            + detailRow("Refund reference", esc(reference))
            + detailRow("Status", esc(status)));
    }


    private static String shell(String heading, String bodyHtml) {
        return "<!doctype html><html><body style=\"margin:0;padding:0;background:#f1f1ec;\">"
            + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f1f1ec;\">"
            + "<tr><td align=\"center\" style=\"padding:24px 12px;\">"
            + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" "
            + "style=\"max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;"
            + "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;\">"
            + "<tr><td style=\"background:" + INK + ";padding:20px 28px;\">"
            + "<span style=\"font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;\">Interview</span>"
            + "<span style=\"font-size:18px;font-weight:700;letter-spacing:-0.02em;color:" + BRAND + ";\">Ace</span>"
            + "</td></tr>"
            + "<tr><td style=\"padding:28px;\">"
            + "<h1 style=\"margin:0 0 18px;font-size:20px;color:" + INK + ";\">" + esc(heading) + "</h1>"
            + bodyHtml
            + "</td></tr>"
            + "<tr><td style=\"padding:20px 28px;border-top:1px solid " + LINE + ";\">"
            + "<p style=\"margin:0;font-size:12px;line-height:1.6;color:" + MUTED + ";\">"
            + "Need help? Contact <a href=\"mailto:" + SUPPORT + "\" style=\"color:" + BRAND + ";\">" + SUPPORT + "</a>."
            + "<br/>© InterviewAce — practice smarter, land the job.</p>"
            + "</td></tr></table></td></tr></table></body></html>";
    }

    private static String detailRow(String label, String value) {
        return "<tr>"
            + "<td style=\"padding:12px 16px;font-size:13px;color:" + MUTED + ";border-bottom:1px solid " + LINE
            + ";width:40%;\">" + esc(label) + "</td>"
            + "<td style=\"padding:12px 16px;font-size:13px;font-weight:600;color:" + INK
            + ";border-bottom:1px solid " + LINE + ";\">" + value + "</td>"
            + "</tr>";
    }

    private static String ctaButton(String label, String url) {
        if (url == null || url.isBlank()) return "";
        return "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:24px 0 0;\">"
            + "<tr><td style=\"border-radius:999px;background:" + BRAND + ";\">"
            + "<a href=\"" + esc(url) + "\" style=\"display:inline-block;padding:12px 28px;font-size:14px;"
            + "font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;\">" + esc(label) + "</a>"
            + "</td></tr></table>";
    }

    /** Minimal HTML escaping for interpolated values. */
    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
