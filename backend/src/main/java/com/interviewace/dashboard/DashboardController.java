package com.interviewace.dashboard;

import com.interviewace.security.CurrentUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Single endpoint backing the developer dashboard's computed metrics. Keeping
 * the aggregation server-side means the dashboard, leaderboard and profile all
 * read the same numbers from the same source.
 */
@RestController
@RequestMapping("/api/me/dashboard")
@PreAuthorize("hasRole('DEVELOPER')")
public class DashboardController {

    private final DashboardService dashboard;

    public DashboardController(DashboardService dashboard) {
        this.dashboard = dashboard;
    }

    @GetMapping
    public DeveloperDashboardDto get() {
        return dashboard.forDeveloper(CurrentUser.id());
    }
}
