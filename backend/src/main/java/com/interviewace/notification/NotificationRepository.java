package com.interviewace.notification;

import com.interviewace.notification.domain.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    Page<Notification> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);

    long countByUserIdAndUnread(Long userId, boolean unread);

    @Modifying
    @Query("UPDATE Notification n SET n.unread = false WHERE n.userId = :userId AND n.unread = true")
    int markAllReadFor(@Param("userId") Long userId);
}
