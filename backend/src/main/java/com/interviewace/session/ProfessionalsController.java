package com.interviewace.session;

import com.interviewace.session.dto.ProfessionalCardDto;
import com.interviewace.session.dto.ProfessionalDetailDto;
import com.interviewace.session.dto.ReviewDto;
import com.interviewace.session.service.ProfessionalSearchService;
import com.interviewace.session.service.ReviewService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/professionals")
public class ProfessionalsController {

    private final ProfessionalSearchService search;
    private final ReviewService reviews;

    public ProfessionalsController(ProfessionalSearchService search, ReviewService reviews) {
        this.search = search;
        this.reviews = reviews;
    }

    @GetMapping
    public ResponseEntity<Page<ProfessionalCardDto>> list(
        @RequestParam(required = false) String domain,
        @RequestParam(required = false) Double minRating,
        @RequestParam(required = false) Long maxRatePaise,
        @RequestParam(required = false, name = "q") String query,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size) {

        // Clamp/sanitize inputs — invalid filters must never reach the query.
        if (size > 100) size = 100;
        if (size < 1) size = 20;
        if (page < 0) page = 0;
        if (minRating != null) minRating = Math.max(0.0, Math.min(5.0, minRating));
        if (maxRatePaise != null && maxRatePaise < 0) maxRatePaise = null;
        if (query != null && query.length() > 120) query = query.substring(0, 120);
        return ResponseEntity.ok(search.search(domain, minRating, maxRatePaise, query, PageRequest.of(page, size)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProfessionalDetailDto> detail(@PathVariable Long id) {
        return ResponseEntity.ok(search.detail(id));
    }

    @GetMapping("/{id}/reviews")
    public ResponseEntity<Page<ReviewDto>> reviews(@PathVariable Long id,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(reviews.listForProfessional(id, page, size));
    }
}
