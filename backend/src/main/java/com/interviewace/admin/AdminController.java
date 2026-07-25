package com.interviewace.admin;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Admin-only professional approval queue. A professional who registers starts
 * with verified = false: invisible to developers, unbookable, and unable to
 * accept requests — until an admin approves them here.
 *
 * The admin account itself can't be self-registered (signup rejects ADMIN);
 * it's bootstrapped from ADMIN_EMAIL / ADMIN_PASSWORD env vars (AdminBootstrap).
 */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService admin;
    private final com.interviewace.audit.AuditService audit;
    private final com.interviewace.user.UserService userService;
    private final com.interviewace.files.FileStorageService files;

    public AdminController(AdminService admin, com.interviewace.audit.AuditService audit,
                           com.interviewace.user.UserService userService,
                           com.interviewace.files.FileStorageService files) {
        this.admin = admin;
        this.audit = audit;
        this.userService = userService;
        this.files = files;
    }

    /** Real-time platform-health snapshot (user + session counts) for the overview. */
    @GetMapping("/overview")
    public ResponseEntity<AdminOverviewDto> overview() {
        return ResponseEntity.ok(admin.overview());
    }

    /** Aggregated business-analytics series (user growth, revenue, domains, sessions) for charts. */
    @GetMapping("/analytics/reports")
    public ResponseEntity<AdminReportsDtos.Reports> reports() {
        return ResponseEntity.ok(admin.reports());
    }

    /** User directory across all roles. role = DEVELOPER|PROFESSIONAL|ADMIN|all; q = name/email. */
    @GetMapping("/users")
    public ResponseEntity<List<AdminUserDtos.UserRow>> users(
            @RequestParam(defaultValue = "all") String role,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(admin.listUsers(role, q));
    }

    /** Full account view: profile, role summary, and recent interview history. */
    @GetMapping("/users/{id}")
    public ResponseEntity<AdminUserDtos.UserDetail> userDetail(@PathVariable Long id) {
        return ResponseEntity.ok(admin.userDetail(id));
    }

    /**
     * Streams a candidate's résumé. Résumés live in private storage, so this is
     * the only way an admin can read one — there is no public URL. ADMIN-only,
     * enforced at the class level.
     */
    @GetMapping("/users/{id}/resume")
    public ResponseEntity<byte[]> userResume(@PathVariable Long id) {
        return ResponseEntity.ok()
            .header("Content-Disposition", "inline; filename=\"resume.pdf\"")
            .header("Content-Type", "application/pdf")
            .header("Cache-Control", "private, no-store")
            .body(files.readPrivateFile(userService.resumeStoredPath(id)));
    }

    /** Suspend or reactivate an account (body: {"suspended": true|false}). */
    @PutMapping("/users/{id}/suspend")
    public ResponseEntity<AdminUserDtos.UserRow> suspend(@PathVariable Long id,
            @RequestBody(required = false) java.util.Map<String, Object> body) {
        boolean suspended = body == null || !Boolean.FALSE.equals(body.get("suspended"));
        AdminUserDtos.UserRow row = admin.setSuspended(id, suspended);
        audit.log(suspended ? "USER_SUSPENDED" : "USER_REACTIVATED", "user", id, row.email());
        return ResponseEntity.ok(row);
    }

    /**
     * Directory with verification filters + search.
     *  status = pending (default) | verified | rejected | docs | suspended | expired | all
     *  q      = name / company / email / LinkedIn
     */
    @GetMapping("/professionals")
    public ResponseEntity<List<AdminProfessionalDto>> professionals(
            @RequestParam(defaultValue = "pending") String status,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(admin.listProfessionals(status, q));
    }

    @PutMapping("/professionals/{id}/approve")
    public ResponseEntity<AdminProfessionalDto> approve(@PathVariable Long id) {
        AdminProfessionalDto dto = admin.approve(id);
        audit.log("PROFESSIONAL_APPROVED", "professional", id, dto.name());
        return ResponseEntity.ok(dto);
    }

    @PutMapping("/professionals/{id}/revoke")
    public ResponseEntity<AdminProfessionalDto> revoke(@PathVariable Long id) {
        AdminProfessionalDto dto = admin.revoke(id);
        audit.log("PROFESSIONAL_SUSPENDED", "professional", id, dto.name());
        return ResponseEntity.ok(dto);
    }

    /** Mark the professional's payout details as reviewed (body: {"verified": true|false}). */
    @PutMapping("/professionals/{id}/verify-payout")
    public ResponseEntity<AdminProfessionalDto> verifyPayout(@PathVariable Long id,
            @RequestBody(required = false) java.util.Map<String, Object> body) {
        boolean verified = body == null || !Boolean.FALSE.equals(body.get("verified"));
        AdminProfessionalDto dto = admin.verifyPayout(id, verified);
        audit.log(verified ? "PAYOUT_VERIFIED" : "PAYOUT_UNVERIFIED", "professional", id, dto.name());
        return ResponseEntity.ok(dto);
    }
}
