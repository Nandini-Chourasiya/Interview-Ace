package com.interviewace.notification;

import com.interviewace.notification.domain.NotificationCategory;
import com.interviewace.notification.domain.NotificationPreference;
import com.interviewace.notification.dto.NotificationPreferenceDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class NotificationPreferenceService {

    private final NotificationPreferenceRepository repo;

    public NotificationPreferenceService(NotificationPreferenceRepository repo) {
        this.repo = repo;
    }

    @Transactional(readOnly = true)
    public NotificationPreferenceDto get(Long userId) {
        return NotificationPreferenceDto.from(getOrDefault(userId));
    }

    public NotificationPreferenceDto update(Long userId, NotificationPreferenceDto req) {
        NotificationPreference p = repo.findById(userId).orElseGet(() -> new NotificationPreference(userId));
        req.applyTo(p);
        return NotificationPreferenceDto.from(repo.save(p));
    }

    /** Used by NotificationService to gate delivery — never persists a row for a read. */
    @Transactional(readOnly = true)
    public boolean isEnabled(Long userId, NotificationCategory category) {
        return repo.findById(userId).map(p -> p.isEnabled(category)).orElse(true);
    }

    private NotificationPreference getOrDefault(Long userId) {
        return repo.findById(userId).orElseGet(() -> new NotificationPreference(userId));
    }
}
