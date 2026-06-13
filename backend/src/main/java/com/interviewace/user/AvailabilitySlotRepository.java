package com.interviewace.user;

import com.interviewace.user.domain.AvailabilitySlot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

public interface AvailabilitySlotRepository extends JpaRepository<AvailabilitySlot, Long> {

    List<AvailabilitySlot> findByProfessionalId(Long professionalId);

    @Transactional
    void deleteByProfessionalId(Long professionalId);
}
