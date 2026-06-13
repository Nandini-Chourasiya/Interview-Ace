package com.interviewace.notification;

import com.interviewace.common.ApiException;
import com.interviewace.notification.dto.NotificationDto;
import com.interviewace.security.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notifications;

    public NotificationController(NotificationService notifications) {
        this.notifications = notifications;
    }

    @GetMapping
    public ResponseEntity<Page<NotificationDto>> list(@RequestParam(defaultValue = "0") int page,
                                                      @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(notifications.list(CurrentUser.id(), page, size));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<Map<String, Long>> unreadCount() {
        return ResponseEntity.ok(Map.of("count", notifications.unreadCount(CurrentUser.id())));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<NotificationDto> markRead(@PathVariable Long id) {
        NotificationDto dto = notifications.markRead(CurrentUser.id(), id);
        if (dto == null) throw ApiException.notFound("Notification");
        return ResponseEntity.ok(dto);
    }

    @PutMapping("/read-all")
    public ResponseEntity<Map<String, Integer>> markAllRead() {
        int n = notifications.markAllRead(CurrentUser.id());
        return ResponseEntity.ok(Map.of("updated", n));
    }
}
