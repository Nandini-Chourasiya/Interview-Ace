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

    /** Full reward: stayed in the room until the timer ended. */
    private static final int GD_FULL_XP = 50;
    /** Partial reward: actually joined, but left before the discussion ended. */
    private static final int GD_PARTIAL_XP = 25;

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

            // Full reward — anyone still in the room when the timer ended.
            List<GdParticipant> still = participants.findByRoomIdAndLeftAtIsNull(r.getId());
            for (GdParticipant p : still) {
                p.setXpEarned(GD_FULL_XP);
                p.setLeftAt(now);
                participants.save(p);
                xp.awardXp(p.getUserId(), GD_FULL_XP, "gd:" + r.getCategory());
                notifyGdComplete(p.getUserId(), r, GD_FULL_XP);
            }
            // Partial reward — participants who joined but left before the end.
            // The still-present set above was just marked xpEarned=GD_FULL_XP, so
            // the "unpaid" guard skips them here; every participant is therefore
            // paid exactly once, and the ACTIVE→ENDED flip stops the next 30-second
            // sweep from ever re-paying anyone in this room.
            for (GdParticipant p : participants.findByRoomId(r.getId())) {
                boolean unpaid = p.getXpEarned() == null || p.getXpEarned() == 0;
                if (p.getLeftAt() != null && unpaid) {
                    p.setXpEarned(GD_PARTIAL_XP);
                    participants.save(p);
                    xp.awardXp(p.getUserId(), GD_PARTIAL_XP, "gd:" + r.getCategory());
                    notifyGdComplete(p.getUserId(), r, GD_PARTIAL_XP);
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

    /**
     * Best-effort end-of-room notification. A failure here must NEVER propagate:
     * awardXp already committed in its own REQUIRES_NEW transaction, so rolling
     * back this outer transaction (room → ACTIVE, leftAt → null) would let the
     * next 30-second sweep award the same XP again.
     */
    private void notifyGdComplete(Long userId, GdRoom r, int amount) {
        try {
            notifications.notify(
                userId,
                NotificationType.SESSION_COMPLETED,
                "GD discussion complete",
                "You earned +" + amount + " XP in: " + r.getTopic(),
                "/gd/rooms"
            );
        } catch (Exception e) {
            log.warn("End-of-room notification for user {} (room {}) failed: {}",
                userId, r.getId(), e.getMessage());
        }
    }
}
