package com.interviewace.session.service;

import com.interviewace.session.SessionRequestRepository;
import com.interviewace.session.domain.RequestStatus;
import com.interviewace.session.domain.SessionRequest;
import com.interviewace.session.dto.AcceptRequestDto;
import com.interviewace.user.AvailabilitySlotRepository;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.AvailabilitySlot;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A professional's Schedule page always showed "0 booked" no matter how many
 * sessions were confirmed — BookingService.accept() created the MockSession
 * but never touched availability_slot, so the grid cell the booking landed on
 * stayed AVAILABLE (or blank) forever instead of locking BOOKED.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:bookingavailtest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class BookingAvailabilityIntegrationTest {

    @Autowired BookingService booking;
    @Autowired UserRepository users;
    @Autowired ProfessionalProfileRepository proProfiles;
    @Autowired AvailabilitySlotRepository slots;
    @Autowired SessionRequestRepository requests;

    private User addUser(String email, String name, Role role) {
        User u = new User();
        u.setEmail(email);
        u.setName(name);
        u.setRole(role);
        u.setPasswordHash("x");
        return users.save(u);
    }

    @Test
    void acceptingARequest_marksTheChosenSlotBooked() {
        User dev = addUser("booking-dev@test.local", "Dev", Role.DEVELOPER);
        User pro = addUser("booking-pro@test.local", "Pro", Role.PROFESSIONAL);
        ProfessionalProfile profile = new ProfessionalProfile();
        profile.setUserId(pro.getId());
        profile.setVerified(true); // booking requires an admin-approved professional
        proProfiles.save(profile);

        // Pre-mark the cell AVAILABLE, as a professional would via Schedule.
        // Pick a fixed future Monday 10:00 IST so day/hour math is unambiguous.
        ZonedDateTime nextMonday10am = ZonedDateTime.now(ZoneId.of("Asia/Kolkata"))
            .plusWeeks(1).with(java.time.DayOfWeek.MONDAY).withHour(10).withMinute(0).withSecond(0).withNano(0);
        Instant chosenSlot = nextMonday10am.toInstant();
        slots.save(new AvailabilitySlot(pro.getId(), (short) 0, (short) 10, "AVAILABLE"));

        SessionRequest req = new SessionRequest();
        req.setDeveloperId(dev.getId());
        req.setProfessionalId(pro.getId());
        req.setDomain("Backend");
        req.setDurationMin(45);
        req.setStatus(RequestStatus.PENDING);
        req = requests.save(req);

        booking.accept(pro.getId(), req.getId(), new AcceptRequestDto(chosenSlot, "VIDEO"));

        AvailabilitySlot slot = slots.findByProfessionalIdAndDayOfWeekAndHourSlot(pro.getId(), (short) 0, (short) 10)
            .orElseThrow(() -> new AssertionError("expected the Monday-10:00 slot to exist"));
        assertEquals("BOOKED", slot.getStatus(), "the slot the booking landed on must be locked BOOKED");
    }

    @Test
    void acceptingARequest_createsABookedSlot_evenIfNeverMarkedAvailable() {
        User dev = addUser("booking-dev2@test.local", "Dev2", Role.DEVELOPER);
        User pro = addUser("booking-pro2@test.local", "Pro2", Role.PROFESSIONAL);
        ProfessionalProfile profile = new ProfessionalProfile();
        profile.setUserId(pro.getId());
        profile.setVerified(true); // booking requires an admin-approved professional
        proProfiles.save(profile);

        ZonedDateTime nextTuesday3pm = ZonedDateTime.now(ZoneId.of("Asia/Kolkata"))
            .plusWeeks(1).with(java.time.DayOfWeek.TUESDAY).withHour(15).withMinute(0).withSecond(0).withNano(0);
        Instant chosenSlot = nextTuesday3pm.toInstant();

        SessionRequest req = new SessionRequest();
        req.setDeveloperId(dev.getId());
        req.setProfessionalId(pro.getId());
        req.setDomain("Frontend");
        req.setDurationMin(30);
        req.setStatus(RequestStatus.PENDING);
        req = requests.save(req);

        booking.accept(pro.getId(), req.getId(), new AcceptRequestDto(chosenSlot, "TEXT"));

        AvailabilitySlot slot = slots.findByProfessionalIdAndDayOfWeekAndHourSlot(pro.getId(), (short) 1, (short) 15)
            .orElseThrow(() -> new AssertionError("booking must materialize a slot even with no prior AVAILABLE row"));
        assertEquals("BOOKED", slot.getStatus());
    }
}
