package com.interviewace.session;

import com.interviewace.security.CurrentUser;
import com.interviewace.session.dto.CreateReviewDto;
import com.interviewace.session.dto.ReviewDto;
import com.interviewace.session.service.ReviewService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/sessions/{sessionId}/review")
public class ReviewController {

    private final ReviewService reviews;

    public ReviewController(ReviewService reviews) {
        this.reviews = reviews;
    }

    @PostMapping
    public ResponseEntity<ReviewDto> create(@PathVariable Long sessionId,
                                            @Valid @RequestBody CreateReviewDto dto) {
        return ResponseEntity.ok(reviews.create(CurrentUser.id(), sessionId, dto));
    }

    /** Both participants' reviews for this session (participants only). */
    @GetMapping
    public ResponseEntity<java.util.List<ReviewDto>> forSession(@PathVariable Long sessionId) {
        return ResponseEntity.ok(reviews.listForSession(CurrentUser.id(), sessionId));
    }
}
