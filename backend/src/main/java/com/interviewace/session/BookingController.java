package com.interviewace.session;

import com.interviewace.security.CurrentUser;
import com.interviewace.session.dto.AcceptRequestDto;
import com.interviewace.session.dto.CreateRequestDto;
import com.interviewace.session.dto.RequestSummaryDto;
import com.interviewace.session.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/sessions/requests")
public class BookingController {

    private final BookingService bookings;

    public BookingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PostMapping
    @PreAuthorize("hasRole('DEVELOPER')")
    public ResponseEntity<RequestSummaryDto> create(@Valid @RequestBody CreateRequestDto dto) {
        return ResponseEntity.ok(bookings.create(CurrentUser.id(), dto));
    }

    @PutMapping("/{id}/accept")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public ResponseEntity<RequestSummaryDto> accept(@PathVariable Long id,
                                                    @Valid @RequestBody AcceptRequestDto dto) {
        return ResponseEntity.ok(bookings.accept(CurrentUser.id(), id, dto));
    }

    @PutMapping("/{id}/reject")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public ResponseEntity<RequestSummaryDto> reject(@PathVariable Long id) {
        return ResponseEntity.ok(bookings.reject(CurrentUser.id(), id));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('DEVELOPER')")
    public ResponseEntity<RequestSummaryDto> cancel(@PathVariable Long id) {
        return ResponseEntity.ok(bookings.cancel(CurrentUser.id(), id));
    }

    @GetMapping("/{id}")
    public ResponseEntity<RequestSummaryDto> detail(@PathVariable Long id) {
        return ResponseEntity.ok(bookings.detail(CurrentUser.id(), id));
    }

    @GetMapping("/incoming")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public ResponseEntity<Page<RequestSummaryDto>> incoming(@RequestParam(defaultValue = "0") int page,
                                                            @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(bookings.incoming(CurrentUser.id(), page, size));
    }

    @GetMapping("/outgoing")
    @PreAuthorize("hasRole('DEVELOPER')")
    public ResponseEntity<Page<RequestSummaryDto>> outgoing(@RequestParam(defaultValue = "0") int page,
                                                            @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(bookings.outgoing(CurrentUser.id(), page, size));
    }
}
