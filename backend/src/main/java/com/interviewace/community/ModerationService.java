package com.interviewace.community;

import com.interviewace.common.ApiException;
import com.interviewace.community.domain.Post;
import com.interviewace.community.domain.PostComment;
import com.interviewace.community.domain.PostReport;
import com.interviewace.user.UserRepository;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Community moderation: users report a post or comment; an admin reviews the
 * queue and either dismisses the report or removes the offending content
 * (which auto-resolves every open report against it).
 */
@Service
@Transactional
public class ModerationService {

    public record ReportRow(Long id, String contentType, Long contentId, String preview,
                            String authorName, String reporterName, String reason,
                            String status, Instant createdAt) {}

    private final PostReportRepository reports;
    private final PostRepository posts;
    private final PostCommentRepository comments;
    private final UserRepository users;
    private final EntityManager em;

    public ModerationService(PostReportRepository reports, PostRepository posts,
                             PostCommentRepository comments, UserRepository users, EntityManager em) {
        this.reports = reports;
        this.posts = posts;
        this.comments = comments;
        this.users = users;
        this.em = em;
    }

    /* ── user side ── */

    public void report(Long reporterId, Long postId, Long commentId, String reason) {
        if ((postId == null) == (commentId == null)) {
            throw ApiException.badRequest("Report exactly one of a post or a comment");
        }
        if (reason == null || reason.trim().isBlank()) {
            throw ApiException.badRequest("Please say what's wrong with this content");
        }
        if (postId != null && !posts.existsById(postId)) throw ApiException.notFound("Post");
        if (commentId != null && !comments.existsById(commentId)) throw ApiException.notFound("Comment");
        reports.save(new PostReport(postId, commentId, reporterId, reason.trim()));
    }

    /* ── admin side ── */

    @Transactional(readOnly = true)
    public List<ReportRow> list(String status) {
        List<PostReport> rows;
        if (status == null || status.isBlank() || status.equalsIgnoreCase("all")) {
            rows = reports.findAllByOrderByCreatedAtDesc();
        } else {
            PostReport.Status st;
            try { st = PostReport.Status.valueOf(status.trim().toUpperCase()); }
            catch (IllegalArgumentException e) { throw ApiException.badRequest("Unknown status: " + status); }
            rows = reports.findByStatusOrderByCreatedAtDesc(st);
        }
        return rows.stream().map(this::row).toList();
    }

    public void dismiss(Long reportId, Long adminId) {
        PostReport r = reports.findById(reportId).orElseThrow(() -> ApiException.notFound("Report"));
        r.setStatus(PostReport.Status.DISMISSED);
        r.setResolvedAt(Instant.now());
        r.setResolvedById(adminId);
        reports.save(r);
    }

    /** Removes a post and its comments, and actions every open report against it. */
    public void deletePost(Long postId, Long adminId) {
        if (!posts.existsById(postId)) throw ApiException.notFound("Post");
        em.createQuery("DELETE FROM PostComment c WHERE c.postId = :pid")
            .setParameter("pid", postId).executeUpdate();
        posts.deleteById(postId);
        actionReports(reports.findByPostIdAndStatus(postId, PostReport.Status.OPEN), adminId);
    }

    /** Removes a single comment (decrementing its post's counter) and actions its reports. */
    public void deleteComment(Long commentId, Long adminId) {
        PostComment c = comments.findById(commentId).orElseThrow(() -> ApiException.notFound("Comment"));
        posts.findById(c.getPostId()).ifPresent(p -> {
            int n = p.getCommentCount() == null ? 0 : p.getCommentCount();
            p.setCommentCount(Math.max(0, n - 1));
            posts.save(p);
        });
        comments.deleteById(commentId);
        actionReports(reports.findByCommentIdAndStatus(commentId, PostReport.Status.OPEN), adminId);
    }

    private void actionReports(List<PostReport> open, Long adminId) {
        for (PostReport r : open) {
            r.setStatus(PostReport.Status.ACTIONED);
            r.setResolvedAt(Instant.now());
            r.setResolvedById(adminId);
        }
        reports.saveAll(open);
    }

    private ReportRow row(PostReport r) {
        String contentType, preview = null;
        Long authorId = null;
        if (r.getPostId() != null) {
            contentType = "post";
            Post p = posts.findById(r.getPostId()).orElse(null);
            if (p != null) { authorId = p.getAuthorId(); preview = p.getTitle(); }
            else preview = "(post deleted)";
        } else {
            contentType = "comment";
            PostComment c = comments.findById(r.getCommentId()).orElse(null);
            if (c != null) { authorId = c.getAuthorId(); preview = c.getBody(); }
            else preview = "(comment deleted)";
        }
        if (preview != null && preview.length() > 160) preview = preview.substring(0, 160) + "…";
        return new ReportRow(r.getId(), contentType,
            r.getPostId() != null ? r.getPostId() : r.getCommentId(),
            preview, nameOf(authorId), nameOf(r.getReporterId()), r.getReason(),
            r.getStatus().name(), r.getCreatedAt());
    }

    private String nameOf(Long userId) {
        return userId == null ? null : users.findById(userId).map(u -> u.getName()).orElse(null);
    }
}
