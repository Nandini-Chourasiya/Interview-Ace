package com.interviewace.audit;

import com.interviewace.security.CurrentUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Instant;

/**
 * Records critical admin actions to an append-only trail. Logging is
 * best-effort: a failure here is logged but never breaks the action that was
 * already committed. The acting admin is read from the security context.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditLogRepository repo;

    public AuditService(AuditLogRepository repo) {
        this.repo = repo;
    }

    public void log(String action, String targetType, Long targetId, String detail) {
        try {
            Long actorId = null;
            String actorEmail = null;
            try {
                var p = CurrentUser.get();
                actorId = p.id();
                actorEmail = p.email();
            } catch (Exception ignored) {
                // system-initiated (no request context) — record with no actor
            }
            repo.save(new AuditLog(actorId, actorEmail, action, targetType, targetId,
                detail == null ? null : detail.substring(0, Math.min(detail.length(), 1000))));
        } catch (Exception e) {
            log.warn("Failed to write audit log for action {}: {}", action, e.getMessage());
        }
    }

    public record AuditDto(Long id, String actorEmail, String action, String targetType,
                           Long targetId, String detail, Instant createdAt) {}

    public Page<AuditDto> list(String action, int page, int size) {
        var pg = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100));
        Page<AuditLog> rows = (action == null || action.isBlank())
            ? repo.findAllByOrderByCreatedAtDesc(pg)
            : repo.findByActionOrderByCreatedAtDesc(action.trim(), pg);
        return rows.map(a -> new AuditDto(a.getId(), a.getActorEmail(), a.getAction(),
            a.getTargetType(), a.getTargetId(), a.getDetail(), a.getCreatedAt()));
    }
}
