package com.interviewace.auth;

import com.interviewace.auth.domain.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AuthTokenRepository extends JpaRepository<AuthToken, Long> {
    Optional<AuthToken> findByTokenAndPurpose(String token, AuthToken.Purpose purpose);
    Optional<AuthToken> findFirstByUserIdAndPurposeOrderByCreatedAtDesc(Long userId, AuthToken.Purpose purpose);
}
