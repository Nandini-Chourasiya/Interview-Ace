package com.interviewace.gd.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

@Entity
@Table(name = "gd_participant", uniqueConstraints = @UniqueConstraint(columnNames = {"room_id", "user_id"}))
public class GdParticipant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @CreationTimestamp
    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    @Column(name = "left_at")
    private Instant leftAt;

    @Column(name = "mic_on", nullable = false)
    private boolean micOn = true;

    @Column(name = "cam_on", nullable = false)
    private boolean camOn = true;

    @Column(name = "xp_earned", nullable = false)
    private Integer xpEarned = 0;

    public GdParticipant() {}

    public GdParticipant(Long roomId, Long userId) {
        this.roomId = roomId;
        this.userId = userId;
    }

    public Long getId() { return id; }
    public Long getRoomId() { return roomId; }
    public void setRoomId(Long roomId) { this.roomId = roomId; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Instant getJoinedAt() { return joinedAt; }
    public Instant getLeftAt() { return leftAt; }
    public void setLeftAt(Instant leftAt) { this.leftAt = leftAt; }
    public boolean isMicOn() { return micOn; }
    public void setMicOn(boolean micOn) { this.micOn = micOn; }
    public boolean isCamOn() { return camOn; }
    public void setCamOn(boolean camOn) { this.camOn = camOn; }
    public Integer getXpEarned() { return xpEarned; }
    public void setXpEarned(Integer xpEarned) { this.xpEarned = xpEarned; }
}
