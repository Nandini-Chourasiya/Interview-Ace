package com.interviewace.session;

import com.interviewace.common.ApiException;
import com.interviewace.security.CurrentUser;
import com.interviewace.session.dto.ChatMessage;
import com.interviewace.session.dto.SessionDto;
import com.interviewace.session.service.SessionChatLog;
import com.interviewace.session.service.SessionService;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/sessions")
public class SessionController {

    private final SessionService sessions;
    private final SessionChatLog chatLog;
    private final SimpMessagingTemplate broker;
    private final com.interviewace.settlement.service.SettlementService settlements;

    public SessionController(SessionService sessions, SessionChatLog chatLog, SimpMessagingTemplate broker,
                             com.interviewace.settlement.service.SettlementService settlements) {
        this.sessions = sessions;
        this.chatLog = chatLog;
        this.broker = broker;
        this.settlements = settlements;
    }

    @GetMapping
    public ResponseEntity<Page<SessionDto>> mine(@RequestParam(defaultValue = "0") int page,
                                                 @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(sessions.listMine(CurrentUser.id(), page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<SessionDto> detail(@PathVariable Long id) {
        return ResponseEntity.ok(sessions.detail(CurrentUser.id(), id));
    }

    @PutMapping("/{id}/start")
    public ResponseEntity<SessionDto> start(@PathVariable Long id) {
        return ResponseEntity.ok(sessions.start(CurrentUser.id(), id));
    }

    @PutMapping("/{id}/complete")
    public ResponseEntity<SessionDto> complete(@PathVariable Long id) {
        return ResponseEntity.ok(sessions.complete(CurrentUser.id(), id));
    }

    /** Cancel a scheduled session. A paid session triggers a 100% refund flow. */
    @PutMapping("/{id}/cancel")
    public ResponseEntity<SessionDto> cancel(@PathVariable Long id) {
        return ResponseEntity.ok(sessions.cancel(CurrentUser.id(), id));
    }

    /**
     * Developer disputes a completed professional session (48h window): the
     * settlement goes on hold until an admin resolves it.
     */
    @PostMapping("/{id}/dispute")
    public ResponseEntity<Void> dispute(@PathVariable Long id,
                                        @RequestBody(required = false) Map<String, String> body) {
        settlements.dispute(CurrentUser.id(), id, body == null ? null : body.get("reason"));
        return ResponseEntity.ok().build();
    }

    // ─── Live-room chat (REST + history) ─────────────────────────────────────
    // Sending over REST means a message is accepted even while the sender's
    // WebSocket is reconnecting. The server still broadcasts to the room topic
    // (fast path); clients also poll this history (guaranteed path).

    /** Chat history for the session. Participant-only (detail() enforces it). */
    @GetMapping("/{id}/messages")
    public ResponseEntity<List<SessionChatLog.Entry>> messages(@PathVariable Long id) {
        sessions.detail(CurrentUser.id(), id); // authz: throws if not a participant
        return ResponseEntity.ok(chatLog.list(id));
    }

    /** Send a chat message. Persists to history and broadcasts to the topic. */
    @PostMapping("/{id}/messages")
    public ResponseEntity<SessionChatLog.Entry> postMessage(@PathVariable Long id,
                                                            @jakarta.validation.Valid @RequestBody com.interviewace.common.dto.SendMessageDto body) {
        var me = CurrentUser.get();
        sessions.detail(me.id(), id); // authz
        String text = body.body().trim();
        if (text.isEmpty()) throw ApiException.badRequest("Message body required");
        SessionChatLog.Entry entry = chatLog.append(id, me.id(), me.name(), text);
        try {
            broker.convertAndSend("/topic/sessions/" + id,
                new ChatMessage(me.id(), me.name(), text, entry.sentAt()));
        } catch (Exception ignored) { /* poll path still delivers */ }
        return ResponseEntity.ok(entry);
    }
}
