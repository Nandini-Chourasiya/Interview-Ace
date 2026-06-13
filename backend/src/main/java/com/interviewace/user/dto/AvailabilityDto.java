package com.interviewace.user.dto;

import java.util.List;

/**
 * Wire format for a professional's weekly availability grid.
 * Each slot is { day: 0-6 (Mon-Sun), hour: 0-23, status: "AVAILABLE"|"BOOKED" }.
 */
public record AvailabilityDto(List<Slot> slots) {

    public record Slot(int day, int hour, String status) {}
}
