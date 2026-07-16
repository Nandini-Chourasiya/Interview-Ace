package com.interviewace.verification;

import com.interviewace.security.CurrentUser;
import com.interviewace.verification.domain.VerificationDocument;
import com.interviewace.verification.dto.VerificationDtos.DocumentDto;
import com.interviewace.verification.dto.VerificationDtos.MeDto;
import com.interviewace.verification.service.VerificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * The professional's own verification surface: status + documents + timeline,
 * uploads, submission, and the ONLY way a document file can be read (owner or
 * admin — the files live in private storage, never behind a public URL).
 */
@RestController
@RequestMapping("/api/verification")
public class VerificationController {

    private final VerificationService verification;

    public VerificationController(VerificationService verification) {
        this.verification = verification;
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public MeDto me() {
        return verification.me(CurrentUser.id());
    }

    @PostMapping(value = "/documents", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public DocumentDto upload(@RequestParam("type") String type,
                              @RequestParam("file") MultipartFile file) {
        return verification.upload(CurrentUser.id(), type, file);
    }

    @PostMapping("/submit")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public MeDto submit() {
        return verification.submit(CurrentUser.id());
    }

    /** Remove one of your own not-yet-verified documents (e.g. a duplicate resume). */
    @DeleteMapping("/documents/{id}")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public void deleteDocument(@PathVariable Long id) {
        verification.deleteDocument(CurrentUser.id(), id);
    }

    /** Owner or admin only — never public, never a static URL. */
    @GetMapping("/documents/{id}/download")
    @PreAuthorize("hasAnyRole('PROFESSIONAL','ADMIN')")
    public ResponseEntity<byte[]> download(@PathVariable Long id) {
        boolean isAdmin = CurrentUser.get().role() == com.interviewace.user.domain.Role.ADMIN;
        VerificationDocument doc = verification.loadDocumentForAccess(CurrentUser.id(), isAdmin, id);
        String name = doc.getOriginalName() == null ? ("document-" + id) : doc.getOriginalName();
        return ResponseEntity.ok()
            .header("Content-Disposition", "inline; filename=\"" + name.replace("\"", "") + "\"")
            .header("Content-Type", doc.getContentType() == null ? "application/octet-stream" : doc.getContentType())
            .body(verification.documentBytes(doc));
    }
}
