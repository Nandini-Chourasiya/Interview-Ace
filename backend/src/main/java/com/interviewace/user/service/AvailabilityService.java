package com.interviewace.user.service;

import com.interviewace.user.AvailabilitySlotRepository;
import com.interviewace.user.domain.AvailabilitySlot;
import com.interviewace.user.dto.AvailabilityDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional
public class AvailabilityService {

    private final AvailabilitySlotRepository slots;

    public AvailabilityService(AvailabilitySlotRepository slots) {
        this.slots = slots;
    }

    @Transactional(readOnly = true)
    public AvailabilityDto getFor(Long professionalId) {
        List<AvailabilityDto.Slot> out = slots.findByProfessionalId(professionalId).stream()
            .map(s -> new AvailabilityDto.Slot(s.getDayOfWeek(), s.getHourSlot(), s.getStatus()))
            .toList();
        return new AvailabilityDto(out);
    }

    /**
     * Replace the professional's AVAILABLE slots with the supplied set.
     * BOOKED slots are preserved — a professional can't un-book a sold session by
     * editing their grid.
     */
    public AvailabilityDto replaceFor(Long professionalId, AvailabilityDto incoming) {
        List<AvailabilitySlot> existing = slots.findByProfessionalId(professionalId);

        // Keep booked slots intact
        List<AvailabilitySlot> booked = existing.stream()
            .filter(s -> "BOOKED".equalsIgnoreCase(s.getStatus()))
            .toList();

        slots.deleteByProfessionalId(professionalId);
        slots.flush();

        List<AvailabilitySlot> toSave = new ArrayList<>(booked.size());
        // Re-insert booked
        for (AvailabilitySlot b : booked) {
            toSave.add(new AvailabilitySlot(professionalId, b.getDayOfWeek(), b.getHourSlot(), "BOOKED"));
        }
        // Insert the new available set, skipping any that collide with a booked slot
        if (incoming != null && incoming.slots() != null) {
            for (AvailabilityDto.Slot s : incoming.slots()) {
                if (s.day() < 0 || s.day() > 6 || s.hour() < 0 || s.hour() > 23) continue;
                if ("BOOKED".equalsIgnoreCase(s.status())) continue; // can't self-assign booked
                boolean collidesBooked = booked.stream()
                    .anyMatch(b -> b.getDayOfWeek() == s.day() && b.getHourSlot() == s.hour());
                if (collidesBooked) continue;
                toSave.add(new AvailabilitySlot(
                    professionalId, (short) s.day(), (short) s.hour(), "AVAILABLE"));
            }
        }

        slots.saveAll(toSave);
        return getFor(professionalId);
    }

    // Matches the timezone the Schedule UI labels its grid with ("Asia/Calcutta (IST)").
    private static final ZoneId SCHEDULE_ZONE = ZoneId.of("Asia/Kolkata");

    /**
     * Marks the schedule cell a newly-accepted booking falls into as BOOKED, so
     * it shows up locked (black) on the professional's Schedule page and can't
     * be double-booked or edited away. Previously nothing ever wrote BOOKED —
     * the grid always showed 0 booked regardless of how many sessions were
     * scheduled. If the slot wasn't marked AVAILABLE first (e.g. the developer
     * proposed a time outside the grid), it's created as BOOKED directly so
     * the session is still reflected.
     */
    public void markBooked(Long professionalId, Instant chosenSlot) {
        if (chosenSlot == null) return;
        ZonedDateTime local = chosenSlot.atZone(SCHEDULE_ZONE);
        // Grid is Mon=0..Sun=6; ZonedDateTime's DayOfWeek is Mon=1..Sun=7.
        short day = (short) (local.getDayOfWeek().getValue() - 1);
        short hour = (short) local.getHour();
        AvailabilitySlot slot = slots.findByProfessionalIdAndDayOfWeekAndHourSlot(professionalId, day, hour)
            .orElseGet(() -> new AvailabilitySlot(professionalId, day, hour, "AVAILABLE"));
        slot.setStatus("BOOKED");
        slots.save(slot);
    }
}
