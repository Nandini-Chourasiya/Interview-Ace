package com.interviewace.user;

import com.interviewace.user.domain.AvailabilitySlot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface AvailabilitySlotRepository extends JpaRepository<AvailabilitySlot, Long> {

    List<AvailabilitySlot> findByProfessionalId(Long professionalId);

    Optional<AvailabilitySlot> findByProfessionalIdAndDayOfWeekAndHourSlot(
        Long professionalId, Short dayOfWeek, Short hourSlot);

    @Transactional
    void deleteByProfessionalId(Long professionalId);
}
