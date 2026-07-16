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

    public AdminController(AdminService admin) {
        this.admin = admin;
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
        return ResponseEntity.ok(admin.approve(id));
    }

    @PutMapping("/professionals/{id}/revoke")
    public ResponseEntity<AdminProfessionalDto> revoke(@PathVariable Long id) {
        return ResponseEntity.ok(admin.revoke(id));
    }

    /** Mark the professional's payout details as reviewed (body: {"verified": true|false}). */
    @PutMapping("/professionals/{id}/verify-payout")
    public ResponseEntity<AdminProfessionalDto> verifyPayout(@PathVariable Long id,
            @RequestBody(required = false) java.util.Map<String, Object> body) {
        boolean verified = body == null || !Boolean.FALSE.equals(body.get("verified"));
        return ResponseEntity.ok(admin.verifyPayout(id, verified));
    }
}
