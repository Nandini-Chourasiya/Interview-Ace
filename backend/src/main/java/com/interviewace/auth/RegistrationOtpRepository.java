package com.interviewace.auth;

import com.interviewace.auth.domain.RegistrationOtp;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

public interface RegistrationOtpRepository extends JpaRepository<RegistrationOtp, Long> {

    /** Latest code entered for an email — used to check the submitted code. */
    Optional<RegistrationOtp> findFirstByEmailIgnoreCaseAndCodeOrderByCreatedAtDesc(String email, String code);

    /** Latest verified code for an email — proves ownership at signup time. */
    Optional<RegistrationOtp> findFirstByEmailIgnoreCaseAndVerifiedTrueOrderByCreatedAtDesc(String email);

    @Transactional
    void deleteByEmailIgnoreCase(String email);
}
