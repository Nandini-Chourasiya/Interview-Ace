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

/**
 * Rooms are addressed externally by their opaque room_code ("gd-…"), never by
 * the sequential numeric id — the id-based paths made every room enumerable
 * by iterating /api/gd/rooms/1, /2, ... A numeric value in {code} simply won't
 * resolve to any room_code and 404s.
 */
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

    /** Join a specific room by its public code. */
    @PostMapping("/rooms/{code}/join")
    public ResponseEntity<JoinResultDto> join(@PathVariable String code) {
        return ResponseEntity.ok(gd.join(CurrentUser.id(), code));
    }

    @PostMapping("/rooms/{code}/leave")
    public ResponseEntity<Void> leave(@PathVariable String code) {
        gd.leave(CurrentUser.id(), gd.requireByCode(code).getId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/rooms/{code}")
    public ResponseEntity<GdRoomDetailDto> detail(@PathVariable String code) {
        return ResponseEntity.ok(gd.detail(CurrentUser.id(), gd.requireByCode(code).getId()));
    }

    @PutMapping("/rooms/{code}/mic")
    public ResponseEntity<Void> mic(@PathVariable String code, @Valid @RequestBody ToggleMediaDto dto) {
        gd.toggleMic(CurrentUser.id(), gd.requireByCode(code).getId(), dto.on());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/rooms/{code}/cam")
    public ResponseEntity<Void> cam(@PathVariable String code, @Valid @RequestBody ToggleMediaDto dto) {
        gd.toggleCam(CurrentUser.id(), gd.requireByCode(code).getId(), dto.on());
        return ResponseEntity.noContent().build();
    }

    /**
     * REST chat send. Persists + broadcasts to /topic/gd/{code}/messages.
     * Unlike the STOMP publish path, this works even while the sender's
     * WebSocket is reconnecting — receivers get it via topic or detail poll.
     */
    @PostMapping("/rooms/{code}/messages")
    public ResponseEntity<GdMessageDto> postMessage(@PathVariable String code,
                                                    @Valid @RequestBody com.interviewace.common.dto.SendMessageDto body) {
        return ResponseEntity.ok(gd.postMessage(CurrentUser.id(), gd.requireByCode(code), body.body()));
    }
}
