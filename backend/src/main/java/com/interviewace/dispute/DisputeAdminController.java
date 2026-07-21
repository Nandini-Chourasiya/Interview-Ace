package com.interviewace.dispute;

import com.interviewace.audit.AuditService;
import com.interviewace.security.CurrentUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Admin dispute-resolution console: review evidence and decide. */
@RestController
@RequestMapping("/api/admin/disputes")
@PreAuthorize("hasRole('ADMIN')")
public class DisputeAdminController {

    private final DisputeService disputes;
    private final AuditService audit;

    public DisputeAdminController(DisputeService disputes, AuditService audit) {
        this.disputes = disputes;
        this.audit = audit;
    }

    /** status = OPEN | UNDER_REVIEW | RESOLVED | DISMISSED | all (default). */
    @GetMapping
    public List<DisputeDtos.Row> list(@RequestParam(required = false) String status) {
        return disputes.adminList(status);
    }

    @GetMapping("/{id}")
    public DisputeDtos.Detail detail(@PathVariable Long id) {
        return disputes.detail(id);
    }

    /** body: { action: REVIEW|RESOLVE|DISMISS, resolution } */
    @PutMapping("/{id}/decision")
    public DisputeDtos.Detail decide(@PathVariable Long id, @RequestBody Map<String, String> body) {
        DisputeDtos.Detail d = disputes.decide(id, body.get("action"), body.get("resolution"), CurrentUser.id());
        audit.log("DISPUTE_" + String.valueOf(body.get("action")).toUpperCase(), "dispute", id, body.get("resolution"));
        return d;
    }
}
