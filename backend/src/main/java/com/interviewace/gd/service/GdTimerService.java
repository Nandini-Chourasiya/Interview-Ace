package com.interviewace.gd.service;

import com.interviewace.gd.GdParticipantRepository;
import com.interviewace.gd.GdRoomRepository;
import com.interviewace.gd.domain.GdParticipant;
import com.interviewace.gd.domain.GdRoom;
import com.interviewace.gd.domain.RoomStatus;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.xp.service.XpService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Runs every 30 seconds, ends GD rooms whose timer has expired,
 * awards XP to participants who were still in the room at the end,
 * and broadcasts the final state to clients.
 */
@Service
public class GdTimerService {

    private static final Logger log = LoggerFactory.getLogger(GdTimerService.class);

    private final GdRoomRepository rooms;
    private final GdParticipantRepository participants;
    private final SimpMessagingTemplate broker;
    private final NotificationService notifications;
    private final XpService xp;

    public GdTimerService(GdRoomRepository rooms,
                          GdParticipantRepository participants,
                          SimpMessagingTemplate broker,
                          NotificationService notifications,
                          XpService xp) {
        this.rooms = rooms;
        this.participants = participants;
        this.broker = broker;
        this.notifications = notifications;
        this.xp = xp;
    }

    @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
    @Transactional
    public void expireFinishedRooms() {
        Instant now = Instant.now();
        List<GdRoom> expired = rooms.findByStatusAndEndsAtBefore(RoomStatus.ACTIVE, now);
        if (expired.isEmpty()) return;

        for (GdRoom r : expired) {
            r.setStatus(RoomStatus.ENDED);
            r.setEndedAt(now);
            rooms.save(r);

            // Award XP to anyone still active in the room
            List<GdParticipant> still = participants.findByRoomIdAndLeftAtIsNull(r.getId());
            for (GdParticipant p : still) {
                p.setXpEarned(r.getXpReward());
                p.setLeftAt(now);
                participants.save(p);
                xp.awardXp(p.getUserId(), r.getXpReward(), "gd:" + r.getCategory());
                // Must not propagate: awardXp commits in its own REQUIRES_NEW
                // transaction, so if a later notify() rolled back this outer
                // transaction (room back to ACTIVE, leftAt back to null), the
                // already-committed XP would be awarded AGAIN on the next
                // 30-second sweep of the same "still expired" room.
                try {
                    notifications.notify(
                        p.getUserId(),
                        NotificationType.SESSION_COMPLETED,
                        "GD discussion complete",
                        "You earned +" + r.getXpReward() + " XP in: " + r.getTopic(),
                        "/gd/rooms"
                    );
                } catch (Exception e) {
                    log.warn("End-of-room notification for user {} (room {}) failed: {}",
                        p.getUserId(), r.getId(), e.getMessage());
                }
            }
            try {
                broker.convertAndSend("/topic/gd/" + r.getId() + "/state",
                    java.util.Map.of("status", "ENDED", "endedAt", now.toString()));
            } catch (Exception e) {
                log.warn("Broadcast end for room {} failed: {}", r.getId(), e.getMessage());
            }

            log.info("Ended GD room {} ('{}') — awarded XP to {} participants",
                r.getId(), r.getTopic(), still.size());
        }
    }
}
