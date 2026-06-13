package com.interviewace.xp;

import com.interviewace.security.CurrentUser;
import com.interviewace.xp.dto.BadgeDto;
import com.interviewace.xp.service.BadgeService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/me/badges")
public class BadgesController {

    private final BadgeService badges;

    public BadgesController(BadgeService badges) {
        this.badges = badges;
    }

    /** All badges with `earned` flag per row. */
    @GetMapping
    public ResponseEntity<List<BadgeDto>> mine() {
        return ResponseEntity.ok(badges.listForUser(CurrentUser.id()));
    }
}
