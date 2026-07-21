package com.interviewace.verification;

import com.interviewace.verification.dto.VerificationDtos.AdminDetailDto;
import com.interviewace.verification.dto.VerificationDtos.AnalyticsDto;
import com.interviewace.verification.dto.VerificationDtos.BulkResultDto;
import com.interviewace.verification.dto.VerificationDtos.DocumentDto;
import com.interviewace.verification.service.VerificationService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Admin verification console: full per-professional review (history, documents,
 * timeline, duplicate flags), decisions with internal + visible notes,
 * per-document review, bulk actions and analytics. Admin-only — this API is
 * the only one that ever serializes internal notes.
 */
@RestController
@RequestMapping("/api/admin/verification")
@PreAuthorize("hasRole('ADMIN')")
public class VerificationAdminController {

    private final VerificationService verification;
    private final com.interviewace.audit.AuditService audit;

    public VerificationAdminController(VerificationService verification,
                                       com.interviewace.audit.AuditService audit) {
        this.verification = verification;
        this.audit = audit;
    }

    @GetMapping("/professionals/{id}")
    public AdminDetailDto detail(@PathVariable Long id) {
        return verification.adminDetail(id);
    }

    /** body: { action: APPROVE|REJECT|REQUEST_DOCUMENTS|SUSPEND, reason, internalNote } */
    @PutMapping("/professionals/{id}/decision")
    public AdminDetailDto decide(@PathVariable Long id, @RequestBody Map<String, String> body) {
        AdminDetailDto dto = verification.decide(id, body.get("action"), body.get("reason"), body.get("internalNote"));
        audit.log("VERIFICATION_" + String.valueOf(body.get("action")).toUpperCase(), "professional", id, body.get("reason"));
        return dto;
    }

    /** body: { status: VERIFIED|REJECTED, note } */
    @PutMapping("/documents/{docId}/status")
    public DocumentDto reviewDocument(@PathVariable Long docId, @RequestBody Map<String, String> body) {
        DocumentDto dto = verification.reviewDocument(docId, body.get("status"), body.get("note"));
        audit.log("DOCUMENT_" + String.valueOf(body.get("status")).toUpperCase(), "document", docId, body.get("note"));
        return dto;
    }

    /** body: { ids: [..], action: APPROVE|REJECT, reason, internalNote } */
    @PostMapping("/bulk")
    public BulkResultDto bulk(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<Number> raw = (List<Number>) body.getOrDefault("ids", List.of());
        List<Long> ids = raw.stream().map(Number::longValue).toList();
        BulkResultDto res = verification.bulk(ids, (String) body.get("action"),
            (String) body.get("reason"), (String) body.get("internalNote"));
        audit.log("VERIFICATION_BULK_" + String.valueOf(body.get("action")).toUpperCase(),
            "professional", null, res.succeeded().size() + " succeeded, " + res.failed().size() + " failed");
        return res;
    }

    @GetMapping("/analytics")
    public AnalyticsDto analytics() {
        return verification.analytics();
    }
}
