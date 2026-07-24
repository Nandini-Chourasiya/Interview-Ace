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

    /* ─────────────── building blocks ─────────────── */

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
