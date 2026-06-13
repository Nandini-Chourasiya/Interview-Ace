package com.interviewace.stranger;

import com.interviewace.security.CurrentUser;
import com.interviewace.stranger.dto.JoinQueueRequest;
import com.interviewace.stranger.dto.QueueStatus;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/stranger")
@PreAuthorize("hasRole('DEVELOPER')")
public class StrangerController {

    private final StrangerMatchService matcher;

    public StrangerController(StrangerMatchService matcher) {
        this.matcher = matcher;
    }

    @PostMapping("/queue")
    public ResponseEntity<QueueStatus> join(@Valid @RequestBody JoinQueueRequest req) {
        return ResponseEntity.ok(matcher.join(CurrentUser.id(), req));
    }

    @DeleteMapping("/queue")
    public ResponseEntity<QueueStatus> leave() {
        return ResponseEntity.ok(matcher.leave(CurrentUser.id()));
    }

    @GetMapping("/status")
    public ResponseEntity<QueueStatus> status() {
        return ResponseEntity.ok(matcher.status(CurrentUser.id()));
    }

    /** Live queue metrics — real numbers for the matchmaking screen. */
    @GetMapping("/stats")
    public ResponseEntity<java.util.Map<String, Object>> stats() {
        return ResponseEntity.ok(java.util.Map.of("waiting", matcher.waitingCount()));
    }
}
