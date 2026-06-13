package com.interviewace.user.domain;

import jakarta.persistence.*;

/**
 * One open (or booked) hour in a professional's weekly schedule.
 * day_of_week: 0=Mon … 6=Sun. hour_slot: 0–23 (we use 9–20 in the UI).
 */
@Entity
@Table(name = "availability_slot")
public class AvailabilitySlot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "professional_id", nullable = false)
    private Long professionalId;

    @Column(name = "day_of_week", nullable = false)
    private Short dayOfWeek;

    @Column(name = "hour_slot", nullable = false)
    private Short hourSlot;

    @Column(nullable = false, length = 16)
    private String status = "AVAILABLE";

    public AvailabilitySlot() {}

    public AvailabilitySlot(Long professionalId, Short dayOfWeek, Short hourSlot, String status) {
        this.professionalId = professionalId;
        this.dayOfWeek = dayOfWeek;
        this.hourSlot = hourSlot;
        this.status = status;
    }

    public Long getId() { return id; }
    public Long getProfessionalId() { return professionalId; }
    public void setProfessionalId(Long professionalId) { this.professionalId = professionalId; }
    public Short getDayOfWeek() { return dayOfWeek; }
    public void setDayOfWeek(Short dayOfWeek) { this.dayOfWeek = dayOfWeek; }
    public Short getHourSlot() { return hourSlot; }
    public void setHourSlot(Short hourSlot) { this.hourSlot = hourSlot; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
