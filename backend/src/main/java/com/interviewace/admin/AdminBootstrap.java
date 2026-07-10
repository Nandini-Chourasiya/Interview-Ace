package com.interviewace.admin;

import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Creates the platform admin account on startup from environment variables —
 * signup deliberately refuses the ADMIN role, so this is the only way an
 * admin comes to exist:
 *
 *   ADMIN_EMAIL=admin@yourdomain.com
 *   ADMIN_PASSWORD=<strong password>
 *
 * With both set: creates the account if missing (or promotes/repairs an
 * existing account with that email to ADMIN and resets its password to the
 * configured one, so a rotated ADMIN_PASSWORD takes effect on next boot).
 * With either unset: does nothing and logs that no admin is configured.
 */
@Component
public class AdminBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String email;
    private final String password;

    public AdminBootstrap(UserRepository users,
                          PasswordEncoder encoder,
                          @Value("${interviewace.admin.email:${ADMIN_EMAIL:}}") String email,
                          @Value("${interviewace.admin.password:${ADMIN_PASSWORD:}}") String password) {
        this.users = users;
        this.encoder = encoder;
        this.email = email;
        this.password = password;
    }

    @Override
    public void run(String... args) {
        if (email == null || email.isBlank() || password == null || password.isBlank()) {
            log.info("No ADMIN_EMAIL/ADMIN_PASSWORD configured — professional approvals unavailable until set");
            return;
        }
        User u = users.findByEmailIgnoreCase(email.trim()).orElse(null);
        if (u == null) {
            u = new User();
            u.setEmail(email.trim().toLowerCase());
            u.setName("Admin");
            u.setRole(Role.ADMIN);
            u.setPasswordHash(encoder.encode(password));
            u.setEmailVerified(true);
            users.save(u);
            log.info("Bootstrapped admin account {}", u.getEmail());
        } else {
            boolean changed = false;
            if (u.getRole() != Role.ADMIN) { u.setRole(Role.ADMIN); changed = true; }
            if (!encoder.matches(password, u.getPasswordHash())) {
                u.setPasswordHash(encoder.encode(password));
                changed = true;
            }
            if (changed) {
                users.save(u);
                log.info("Updated admin account {} from environment configuration", u.getEmail());
            }
        }
    }
}
