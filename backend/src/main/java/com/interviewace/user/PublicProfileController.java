package com.interviewace.user;

import com.interviewace.user.dto.PublicProfileDto;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public (signed-in) view of another user's profile — role-agnostic, so
 * professionals can open developer profiles from their requests just like
 * developers open professional profiles.
 */
@RestController
@RequestMapping("/api/users")
@PreAuthorize("isAuthenticated()")
public class PublicProfileController {

    private final UserService userService;

    public PublicProfileController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/{id}/profile")
    public PublicProfileDto profile(@PathVariable Long id) {
        return userService.publicProfile(id);
    }
}
