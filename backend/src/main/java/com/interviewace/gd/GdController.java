package com.interviewace.gd;

import com.interviewace.gd.dto.*;
import com.interviewace.gd.service.GdRoomService;
import com.interviewace.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/gd")
@PreAuthorize("hasRole('DEVELOPER')")
public class GdController {

    private final GdRoomService gd;

    public GdController(GdRoomService gd) {
        this.gd = gd;
    }

    /** Browse rooms (lobby). */
    @GetMapping("/rooms")
    public ResponseEntity<Page<GdRoomDto>> list(@RequestParam(required = false) String category,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(gd.list(category, page, size));
    }

    /** The caller's GD participation history (My Sessions page). */
    @GetMapping("/my-history")
    public ResponseEntity<List<GdHistoryDto>> myHistory() {
        return ResponseEntity.ok(gd.myHistory(CurrentUser.id()));
    }

    /** List topics (for "Browse topics" drawer / random pick). */
    @GetMapping("/topics")
    public ResponseEntity<List<GdTopicDto>> topics(@RequestParam(required = false) String category) {
        return ResponseEntity.ok(gd.topics(category));
    }

    /** Auto-find a room or create one — the main entry point. */
    @PostMapping("/quick-join")
    public ResponseEntity<JoinResultDto> quickJoin(@RequestBody(required = false) QuickJoinDto req) {
        return ResponseEntity.ok(gd.quickJoin(CurrentUser.id(), req));
    }

    /** Explicit create. */
    @PostMapping("/rooms")
    public ResponseEntity<GdRoomDto> create(@Valid @RequestBody CreateRoomDto dto) {
        return ResponseEntity.ok(gd.create(CurrentUser.id(), dto));
    }

    /** Join a specific room by id. */
    @PostMapping("/rooms/{id}/join")
    public ResponseEntity<JoinResultDto> join(@PathVariable Long id) {
        return ResponseEntity.ok(gd.join(CurrentUser.id(), id));
    }

    @PostMapping("/rooms/{id}/leave")
    public ResponseEntity<Void> leave(@PathVariable Long id) {
        gd.leave(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/rooms/{id}")
    public ResponseEntity<GdRoomDetailDto> detail(@PathVariable Long id) {
        return ResponseEntity.ok(gd.detail(CurrentUser.id(), id));
    }

    @PutMapping("/rooms/{id}/mic")
    public ResponseEntity<Void> mic(@PathVariable Long id, @Valid @RequestBody ToggleMediaDto dto) {
        gd.toggleMic(CurrentUser.id(), id, dto.on());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/rooms/{id}/cam")
    public ResponseEntity<Void> cam(@PathVariable Long id, @Valid @RequestBody ToggleMediaDto dto) {
        gd.toggleCam(CurrentUser.id(), id, dto.on());
        return ResponseEntity.noContent().build();
    }

    /**
     * REST chat send. Persists + broadcasts to /topic/gd/{id}/messages.
     * Unlike the STOMP publish path, this works even while the sender's
     * WebSocket is reconnecting — receivers get it via topic or detail poll.
     */
    @PostMapping("/rooms/{id}/messages")
    public ResponseEntity<GdMessageDto> postMessage(@PathVariable Long id,
                                                    @Valid @RequestBody com.interviewace.common.dto.SendMessageDto body) {
        return ResponseEntity.ok(gd.postMessage(CurrentUser.id(), id, body.body()));
    }
}
