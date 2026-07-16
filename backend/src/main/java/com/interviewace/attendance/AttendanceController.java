package com.interviewace.attendance;

import com.interviewace.security.CurrentUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Presence beacons sent by the live room client: join on entry, heartbeat
 * every minute, leave on exit. These build the attendance record that gates
 * settlements for professional sessions.
 */
@RestController
@RequestMapping("/api/sessions/{sessionId}/attendance")
@PreAuthorize("isAuthenticated()")
public class AttendanceController {

    private final AttendanceService attendance;

    public AttendanceController(AttendanceService attendance) {
        this.attendance = attendance;
    }

    @PostMapping("/join")
    public void join(@PathVariable Long sessionId) {
        attendance.join(CurrentUser.id(), sessionId);
    }

    @PostMapping("/heartbeat")
    public void heartbeat(@PathVariable Long sessionId) {
        attendance.heartbeat(CurrentUser.id(), sessionId);
    }

    @PostMapping("/leave")
    public void leave(@PathVariable Long sessionId) {
        attendance.leave(CurrentUser.id(), sessionId);
    }
}
