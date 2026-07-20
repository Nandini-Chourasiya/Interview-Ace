package com.interviewace.gd.service;

import com.interviewace.common.ApiException;
import com.interviewace.gd.*;
import com.interviewace.gd.domain.*;
import com.interviewace.gd.dto.*;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

@Service
@Transactional
public class GdRoomService {

    private static final Logger log = LoggerFactory.getLogger(GdRoomService.class);
    private static final List<String> AVATAR_COLORS = List.of(
        "#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676", "#15163b"
    );

    private final GdRoomRepository rooms;
    private final GdParticipantRepository participants;
    private final GdMessageRepository messages;
    private final GdTopicRepository topics;
    private final UserRepository users;
    private final SimpMessagingTemplate broker;
    private final org.springframework.transaction.support.TransactionTemplate joinTx;

    public GdRoomService(GdRoomRepository rooms,
                         GdParticipantRepository participants,
                         GdMessageRepository messages,
                         GdTopicRepository topics,
                         UserRepository users,
                         SimpMessagingTemplate broker,
                         org.springframework.transaction.PlatformTransactionManager txManager) {
        this.rooms = rooms;
        this.participants = participants;
        this.messages = messages;
        this.topics = topics;
        this.users = users;
        this.broker = broker;
        // Joins run in their own transaction that COMMITS while the join lock
        // is still held — otherwise a second thread could acquire the lock and
        // read a participant count that doesn't yet include the first join.
        this.joinTx = new org.springframework.transaction.support.TransactionTemplate(txManager);
        this.joinTx.setPropagationBehavior(
            org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /* ─────── List rooms (lobby) ─────── */
    @Transactional(readOnly = true)
    public Page<GdRoomDto> list(String category, int page, int size) {
        var statuses = List.of(RoomStatus.WAITING, RoomStatus.ACTIVE);
        var pageReq = PageRequest.of(page, size);
        Page<GdRoom> result = (category == null || category.isBlank())
            ? rooms.findByStatusInOrderByCreatedAtDesc(statuses, pageReq)
            : rooms.findByCategoryAndStatusInOrderByCreatedAtDesc(category, statuses, pageReq);
        var content = result.getContent().stream().map(this::toRoomDto).toList();
        return new PageImpl<>(content, pageReq, result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public List<GdTopicDto> topics(String category) {
        var list = (category == null || category.isBlank())
            ? topics.findByActiveTrue()
            : topics.findByActiveTrueAndCategory(category);
        return list.stream().map(GdTopicDto::from).toList();
    }

    /**
     * Serialises the capacity-check → insert sequence for room joins. Without
     * it, two users joining a nearly-full room in the same instant both pass
     * the count check and overbook the room (TOCTOU). A JVM-level monitor is
     * sufficient because the app is single-instance by design (see render.yaml);
     * this mirrors the synchronized pattern in StrangerMatchService.join.
     */
    private final Object joinLock = new Object();

    /* ─────── Quick-join: find a room with capacity, or create a new one ─────── */
    public JoinResultDto quickJoin(Long userId, QuickJoinDto req) {
        validateDeveloper(userId);

        String category = req == null ? null : req.category();
        boolean anyCategory = category == null || category.isBlank();
        var joinable = anyCategory ? rooms.findJoinable() : rooms.findJoinableByCategory(category);

        synchronized (joinLock) {
            return joinTx.execute(tx -> {
                // One query for all rooms the user is already in, instead of
                // one membership lookup per candidate room.
                var myActiveRoomIds = participants.findByUserIdAndLeftAtIsNull(userId).stream()
                    .map(com.interviewace.gd.domain.GdParticipant::getRoomId)
                    .collect(java.util.stream.Collectors.toSet());
                for (GdRoom r : joinable) {
                    // already a participant? rejoin same room
                    if (myActiveRoomIds.contains(r.getId())) {
                        return new JoinResultDto(r.getRoomCode(), false, detailFor(r, userId));
                    }
                    long active = participants.countByRoomIdAndLeftAtIsNull(r.getId());
                    if (active < r.getMaxMembers()) {
                        addParticipant(r, userId);
                        broadcastState(r.getId());
                        return new JoinResultDto(r.getRoomCode(), false, detailFor(r, userId));
                    }
                }

                // No room available — create one
                GdRoom created = createRoom(userId, category, null, null, null);
                addParticipant(created, userId);
                broadcastState(created.getId());
                return new JoinResultDto(created.getRoomCode(), true, detailFor(created, userId));
            });
        }
    }

    public JoinResultDto join(Long userId, String roomCode) {
        validateDeveloper(userId);
        GdRoom r = requireByCode(roomCode);
        // Only publicly-joinable rooms (the same statuses the lobby lists) can
        // be entered through this path. Anything else answers with the same
        // 404 as a non-existent code, so ended/private rooms don't leak their
        // existence through a different status code.
        if (r.getStatus() != RoomStatus.WAITING && r.getStatus() != RoomStatus.ACTIVE) {
            throw ApiException.notFound("GD room");
        }
        Long roomId = r.getId();
        JoinResultDto result;
        synchronized (joinLock) {
            result = joinTx.execute(tx -> {
                if (participants.findByRoomIdAndUserIdAndLeftAtIsNull(roomId, userId).isPresent()) {
                    return new JoinResultDto(r.getRoomCode(), false, detailFor(r, userId));
                }
                long active = participants.countByRoomIdAndLeftAtIsNull(roomId);
                if (active >= r.getMaxMembers()) {
                    throw ApiException.conflict("Room is full");
                }
                addParticipant(r, userId);
                return null; // joined — build the response outside the lock
            });
        }
        if (result != null) return result;
        broadcastState(roomId);
        return new JoinResultDto(r.getRoomCode(), false, detailFor(r, userId));
    }

    /**
     * Resolves a public room code to the room, answering 404 for unknown codes.
     * Every externally-reachable path goes through this — the numeric id never
     * appears in URLs, so rooms can't be enumerated.
     */
    public GdRoom requireByCode(String roomCode) {
        if (roomCode == null || roomCode.isBlank()) throw ApiException.notFound("GD room");
        return rooms.findByRoomCode(roomCode).orElseThrow(() -> ApiException.notFound("GD room"));
    }

    public GdRoomDto create(Long userId, CreateRoomDto dto) {
        validateDeveloper(userId);
        GdRoom r = createRoom(userId,
            dto.category(),
            dto.topic(),
            dto.maxMembers(),
            dto.durationSec());
        addParticipant(r, userId);
        broadcastState(r.getId());
        return toRoomDto(r);
    }

    public void leave(Long userId, Long roomId) {
        var part = participants.findByRoomIdAndUserIdAndLeftAtIsNull(roomId, userId)
            .orElseThrow(() -> ApiException.notFound("Participant"));
        part.setLeftAt(Instant.now());
        // Award XP if room is still active and they stuck through enough of it
        GdRoom r = rooms.findById(roomId).orElseThrow();
        if (r.getStatus() == RoomStatus.ACTIVE && r.getStartedAt() != null) {
            long elapsed = Duration.between(r.getStartedAt(), Instant.now()).toSeconds();
            if (elapsed >= r.getDurationSec() * 0.75) {
                part.setXpEarned(r.getXpReward());
            }
        }
        participants.save(part);

        long remaining = participants.countByRoomIdAndLeftAtIsNull(roomId);
        if (remaining == 0) {
            r.setStatus(RoomStatus.ENDED);
            r.setEndedAt(Instant.now());
            rooms.save(r);
        }
        broadcastState(roomId);
    }

    public void toggleMic(Long userId, Long roomId, boolean on) {
        var part = participants.findByRoomIdAndUserIdAndLeftAtIsNull(roomId, userId)
            .orElseThrow(() -> ApiException.notFound("Participant"));
        part.setMicOn(on);
        participants.save(part);
        broadcastState(roomId);
    }

    public void toggleCam(Long userId, Long roomId, boolean on) {
        var part = participants.findByRoomIdAndUserIdAndLeftAtIsNull(roomId, userId)
            .orElseThrow(() -> ApiException.notFound("Participant"));
        part.setCamOn(on);
        participants.save(part);
        broadcastState(roomId);
    }

    @Transactional(readOnly = true)
    public GdRoomDetailDto detail(Long userId, Long roomId) {
        GdRoom r = rooms.findById(roomId).orElseThrow(() -> ApiException.notFound("GD room"));
        return detailFor(r, userId);
    }

    /* ─────── Server-side message persistence (called from STOMP handler) ─────── */
    public GdMessage persistMessage(Long roomId, Long userId, String body) {
        // Verify user is an active participant before persisting
        if (participants.findByRoomIdAndUserIdAndLeftAtIsNull(roomId, userId).isEmpty()) {
            throw ApiException.forbidden("Not in room");
        }
        return messages.save(new GdMessage(roomId, userId, body));
    }

    /* ─────────────── helpers ─────────────── */

    private void validateDeveloper(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (u.getRole() != Role.DEVELOPER) {
            throw ApiException.forbidden("Only developers can use GD rooms");
        }
    }

    // Same construction as StrangerMatchService.generateRoomCode ("rm-" codes):
    // 8 secure-random bytes → 16 hex chars, prefixed for readability.
    private final java.security.SecureRandom random = new java.security.SecureRandom();

    private String generateRoomCode() {
        byte[] bytes = new byte[8];
        random.nextBytes(bytes);
        return "gd-" + java.util.HexFormat.of().formatHex(bytes);
    }

    private GdRoom createRoom(Long userId, String category, String topic, Integer maxMembers, Integer durationSec) {
        GdRoom r = new GdRoom();
        r.setRoomCode(generateRoomCode());
        r.setHostId(userId);
        r.setStatus(RoomStatus.WAITING);
        r.setMaxMembers(maxMembers == null ? 10 : maxMembers);
        r.setDurationSec(durationSec == null ? 1200 : durationSec);
        r.setXpReward(80);

        if (topic != null && !topic.isBlank()) {
            r.setTopic(topic);
            r.setCategory(category == null || category.isBlank() ? "General" : category);
        } else {
            GdTopic picked = pickRandomTopic(category);
            r.setTopic(picked.getTitle());
            r.setCategory(picked.getCategory());
        }
        return rooms.save(r);
    }

    private GdTopic pickRandomTopic(String category) {
        var pool = (category == null || category.isBlank())
            ? topics.findByActiveTrue()
            : topics.findByActiveTrueAndCategory(category);
        if (pool.isEmpty()) pool = topics.findByActiveTrue();
        if (pool.isEmpty()) {
            // Should never happen since V3 seeds 10 topics, but be defensive
            GdTopic fallback = new GdTopic();
            fallback.setTitle("Open discussion");
            fallback.setCategory("General");
            return fallback;
        }
        return pool.get(ThreadLocalRandom.current().nextInt(pool.size()));
    }

    /** The user's GD participation history — feeds the My Sessions page. */
    @Transactional(readOnly = true)
    public List<com.interviewace.gd.dto.GdHistoryDto> myHistory(Long userId) {
        var rows = participants.findTop50ByUserIdOrderByJoinedAtDesc(userId);
        var roomIds = rows.stream().map(GdParticipant::getRoomId).distinct().toList();
        var roomById = new java.util.HashMap<Long, GdRoom>();
        for (GdRoom r : rooms.findAllById(roomIds)) roomById.put(r.getId(), r);
        return rows.stream().map(p -> {
            GdRoom r = roomById.get(p.getRoomId());
            if (r == null) return null;
            boolean stillIn = p.getLeftAt() == null && r.getStatus() != RoomStatus.ENDED;
            return new com.interviewace.gd.dto.GdHistoryDto(
                r.getRoomCode(), r.getTopic(), r.getCategory(), r.getStatus().name(),
                p.getJoinedAt(), p.getLeftAt(), r.getEndedAt(), p.getXpEarned(), stillIn);
        }).filter(java.util.Objects::nonNull).toList();
    }

    private void addParticipant(GdRoom r, Long userId) {
        // Rejoins must REVIVE the old row: gd_participant has a UNIQUE
        // (room_id, user_id) constraint, so inserting again after a leave
        // fails with a 500 and locks the user out of the room.
        GdParticipant p = participants.findByRoomIdAndUserId(r.getId(), userId)
            .map(existing -> {
                existing.setLeftAt(null);
                existing.setMicOn(true);
                existing.setCamOn(true);
                return existing;
            })
            .orElseGet(() -> new GdParticipant(r.getId(), userId));
        participants.save(p);
        // Transition WAITING → ACTIVE once we have ≥ 2 members
        if (r.getStatus() == RoomStatus.WAITING) {
            long active = participants.countByRoomIdAndLeftAtIsNull(r.getId());
            if (active >= 2) {
                r.setStatus(RoomStatus.ACTIVE);
                r.setStartedAt(Instant.now());
                r.setEndsAt(Instant.now().plusSeconds(r.getDurationSec()));
                rooms.save(r);
            }
        }
    }

    private GdRoomDto toRoomDto(GdRoom r) {
        int members = (int) participants.countByRoomIdAndLeftAtIsNull(r.getId());
        return new GdRoomDto(
            r.getRoomCode(), r.getTopic(), r.getCategory(), r.getStatus(),
            members, r.getMaxMembers(), r.getDurationSec(), r.getXpReward(),
            r.getHostId(), r.getStartedAt(), r.getEndsAt(), r.getCreatedAt()
        );
    }

    private GdRoomDetailDto detailFor(GdRoom r, Long selfId) {
        var active = participants.findByRoomIdAndLeftAtIsNull(r.getId());
        var userIds = active.stream().map(GdParticipant::getUserId).distinct().toList();
        Map<Long, User> userMap = users.findAllById(userIds).stream()
            .collect(Collectors.toMap(User::getId, u -> u));

        var dtoParticipants = active.stream().map(p -> {
            User u = userMap.get(p.getUserId());
            String name = u == null ? "Unknown" : u.getName();
            String initials = initialsFor(name);
            String color = AVATAR_COLORS.get((int) (p.getUserId() % AVATAR_COLORS.size()));
            return new GdParticipantDto(
                p.getUserId(), name,
                u == null ? null : u.getAvatarUrl(),
                initials, color,
                p.isMicOn(), p.isCamOn(),
                p.getUserId().equals(selfId)
            );
        }).toList();

        var recentMessages = messages.findByRoomIdOrderByCreatedAtAsc(r.getId()).stream()
            .map(m -> {
                User u = userMap.get(m.getUserId());
                return new GdMessageDto(
                    m.getId(), m.getUserId(),
                    u == null ? "Unknown" : u.getName(),
                    m.getBody(), m.getCreatedAt()
                );
            }).toList();

        Long secondsRemaining = null;
        if (r.getEndsAt() != null && r.getStatus() == RoomStatus.ACTIVE) {
            secondsRemaining = Math.max(0, Duration.between(Instant.now(), r.getEndsAt()).toSeconds());
        }

        return new GdRoomDetailDto(
            r.getRoomCode(), r.getTopic(), r.getCategory(), r.getStatus(),
            r.getMaxMembers(), r.getDurationSec(), r.getXpReward(),
            r.getHostId(), r.getStartedAt(), r.getEndsAt(), secondsRemaining,
            dtoParticipants, recentMessages
        );
    }

    private void broadcastState(Long roomId) {
        try {
            GdRoom r = rooms.findById(roomId).orElse(null);
            if (r == null) return;
            // Topics are keyed by the public room CODE, matching what clients
            // (which only ever see the code) subscribe to.
            // selfId=null → no participant flagged as "isSelf"; the client patches that locally
            broker.convertAndSend("/topic/gd/" + r.getRoomCode() + "/state", detailFor(r, null));
        } catch (Exception e) {
            log.warn("Failed to broadcast state for room {}: {}", roomId, e.getMessage());
        }
    }

    private String initialsFor(String name) {
        if (name == null || name.isBlank()) return "??";
        var parts = name.trim().split("\\s+");
        if (parts.length == 1) return parts[0].substring(0, Math.min(2, parts[0].length())).toUpperCase();
        return (parts[0].charAt(0) + "" + parts[parts.length - 1].charAt(0)).toUpperCase();
    }

    /**
     * Persist a chat message AND broadcast it — callable from REST as well as
     * the STOMP handler. REST sending makes chat transport-independent: even if
     * the sender's WebSocket is mid-reconnect, the message is persisted and
     * broadcast to everyone else (and picked up by the clients' detail poll).
     */
    public GdMessageDto postMessage(Long userId, GdRoom room, String body) {
        if (body == null || body.isBlank()) {
            throw ApiException.badRequest("Message body required");
        }
        GdMessage saved = persistMessage(room.getId(), userId, body.trim());
        User u = users.findById(userId).orElse(null);
        GdMessageDto dto = new GdMessageDto(
            saved.getId(), userId,
            u == null ? "Unknown" : u.getName(),
            saved.getBody(), saved.getCreatedAt());
        try {
            broker.convertAndSend("/topic/gd/" + room.getRoomCode() + "/messages", dto);
        } catch (Exception e) {
            log.warn("Chat broadcast failed for room {}: {}", room.getId(), e.getMessage());
        }
        return dto;
    }

    /**
     * Housekeeping: rooms whose discussion timer has run out are ENDED and any
     * lingering participants are marked as having left. Without this, a
     * participant who closed their tab (or a crashed client) stays "in" the
     * room forever and shows up as a ghost in everyone's People list.
     */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60_000)
    public void endExpiredRooms() {
        Instant now = Instant.now();
        List<GdRoom> expired = rooms.findByStatusAndEndsAtBefore(RoomStatus.ACTIVE, now);
        for (GdRoom r : expired) {
            r.setStatus(RoomStatus.ENDED);
            r.setEndedAt(now);
            rooms.save(r);
            for (GdParticipant p : participants.findByRoomIdAndLeftAtIsNull(r.getId())) {
                p.setLeftAt(now);
                // Award XP to those who stayed to the end
                p.setXpEarned(r.getXpReward());
                participants.save(p);
            }
            broadcastState(r.getId());
            log.info("Auto-ended expired GD room {}", r.getId());
        }
    }
}
