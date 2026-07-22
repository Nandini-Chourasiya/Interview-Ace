package com.interviewace.community;

import com.interviewace.audit.AuditService;
import com.interviewace.community.ModerationService.ReportRow;
import com.interviewace.security.CurrentUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Community reporting + moderation. Any signed-in user can report content;
 * the admin queue and content removal require ADMIN.
 */
@RestController
public class ModerationController {

    private final ModerationService moderation;
    private final AuditService audit;

    public ModerationController(ModerationService moderation, AuditService audit) {
        this.moderation = moderation;
        this.audit = audit;
    }

    /** User reports a post or comment (body: {postId?|commentId?, reason}). */
    @PostMapping("/api/community/reports")
    public void report(@RequestBody Map<String, Object> body) {
        Long postId = numberOrNull(body.get("postId"));
        Long commentId = numberOrNull(body.get("commentId"));
        String reason = (String) body.get("reason");
        moderation.report(CurrentUser.id(), postId, commentId, reason);
    }

    @GetMapping("/api/admin/moderation/reports")
    @PreAuthorize("hasRole('ADMIN')")
    public List<ReportRow> reports(@RequestParam(required = false) String status) {
        return moderation.list(status);
    }

    @PutMapping("/api/admin/moderation/reports/{id}/dismiss")
    @PreAuthorize("hasRole('ADMIN')")
    public void dismiss(@PathVariable Long id) {
        moderation.dismiss(id, CurrentUser.id());
        audit.log("REPORT_DISMISSED", "report", id, null);
    }

    @DeleteMapping("/api/admin/moderation/posts/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public void deletePost(@PathVariable Long id) {
        moderation.deletePost(id, CurrentUser.id());
        audit.log("POST_REMOVED", "post", id, null);
    }

    @DeleteMapping("/api/admin/moderation/comments/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public void deleteComment(@PathVariable Long id) {
        moderation.deleteComment(id, CurrentUser.id());
        audit.log("COMMENT_REMOVED", "comment", id, null);
    }

    private static Long numberOrNull(Object v) {
        return v instanceof Number n ? n.longValue() : null;
    }
}
