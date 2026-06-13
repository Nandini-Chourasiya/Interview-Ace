package com.interviewace.xp;

import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import com.interviewace.xp.dto.LeaderboardEntryDto;
import com.interviewace.xp.service.LeaderboardService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/leaderboard")
public class LeaderboardController {

    private final LeaderboardService leaderboard;

    public LeaderboardController(LeaderboardService leaderboard) {
        this.leaderboard = leaderboard;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> top(@RequestParam(required = false) String domain,
                                                   @RequestParam(required = false) String period,
                                                   @RequestParam(defaultValue = "20") int limit) {
        if (limit > 100) limit = 100;
        Long vId = viewerId();

        List<LeaderboardEntryDto> top;
        if ("week".equalsIgnoreCase(period) || "month".equalsIgnoreCase(period)) {
            var since = java.time.Instant.now().minus(java.time.Duration.ofDays(
                "week".equalsIgnoreCase(period) ? 7 : 30));
            top = leaderboard.topSince(domain, since, limit, vId);
        } else {
            top = leaderboard.top(domain, limit, vId);
        }

        LeaderboardEntryDto me = vId == null ? null : leaderboard.myEntry(vId, domain);
        boolean inTop = top.stream().anyMatch(e -> e.userId().equals(vId));
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("top", top);
        if (me != null && !inTop) body.put("me", me);
        return ResponseEntity.ok(body);
    }

    private Long viewerId() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) return null;
        Object p = auth.getPrincipal();
        return (p instanceof AuthenticatedPrincipal ap) ? ap.id() : null;
    }
}
