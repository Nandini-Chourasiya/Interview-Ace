package com.interviewace.user;

import com.interviewace.user.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    long countByRole(com.interviewace.user.domain.Role role);
    List<User> findByRole(com.interviewace.user.domain.Role role);
}
