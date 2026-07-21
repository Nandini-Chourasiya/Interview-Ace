package com.interviewace.admin;

import java.util.List;

/** Aggregated business-analytics series for the admin reports/charts screen. */
public final class AdminReportsDtos {

    private AdminReportsDtos() {}

    /** A single labelled data point (e.g. "2026-07" → 42, or "Frontend" → 17). */
    public record Point(String label, long value) {}

    public record Reports(
        List<Point> userGrowth,       // new signups per month (last 12 months)
        List<Point> revenueByMonth,   // captured revenue (paise) per month (last 12 months)
        List<Point> topDomains,       // most-booked session domains
        List<Point> sessionsByType,   // sessions grouped by type
        List<Point> sessionsByStatus  // sessions grouped by status
    ) {}
}
