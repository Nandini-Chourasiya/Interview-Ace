package com.interviewace.user.service;

import com.interviewace.user.AvailabilitySlotRepository;
import com.interviewace.user.domain.AvailabilitySlot;
import com.interviewace.user.dto.AvailabilityDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
}
