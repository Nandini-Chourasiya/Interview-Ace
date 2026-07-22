package com.interviewace.notification;

import com.interviewace.audit.AuditService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Admin platform-wide announcements. */
@RestController
@RequestMapping("/api/admin/broadcast")
@PreAuthorize("hasRole('ADMIN')")
public class AdminBroadcastController {

    private final BroadcastService broadcast;
    private final AuditService audit;

    public AdminBroadcastController(BroadcastService broadcast, AuditService audit) {
        this.broadcast = broadcast;
        this.audit = audit;
    }

    /** body: { title, body, role?: DEVELOPER|PROFESSIONAL|ALL, email?: boolean } */
    @PostMapping
    public Map<String, Object> send(@RequestBody Map<String, Object> body) {
        String title = (String) body.get("title");
        String message = (String) body.get("body");
        String role = (String) body.get("role");
        boolean email = Boolean.TRUE.equals(body.get("email"));
        int recipients = broadcast.broadcast(title, message, role, email);
        audit.log("BROADCAST_SENT", "notification", null,
            recipients + " recipients" + (role == null ? "" : " (" + role + ")") + (email ? " + email" : ""));
        return Map.of("recipients", recipients);
    }
}
