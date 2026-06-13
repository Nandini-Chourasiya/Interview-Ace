package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.session.ReviewRepository;
import com.interviewace.session.domain.Review;
import com.interviewace.session.dto.CreateReviewDto;
import com.interviewace.session.dto.ReviewDto;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
@Transactional
public class ReviewService {

    private final ReviewRepository reviews;
    private final MockSessionRepository sessions;
    private final UserRepository users;
    private final ProfessionalProfileRepository proProfiles;
    private final NotificationService notifications;

    public ReviewService(ReviewRepository reviews,
                         MockSessionRepository sessions,
                         UserRepository users,
                         ProfessionalProfileRepository proProfiles,
                         NotificationService notifications) {
        this.reviews = reviews;
        this.sessions = sessions;
        this.users = users;
        this.proProfiles = proProfiles;
        this.notifications = notifications;
    }

    public ReviewDto create(Long raterId, Long sessionId, CreateReviewDto dto) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        if (s.getStatus() != SessionStatus.COMPLETED) {
            throw ApiException.badRequest("Can only review completed sessions");
        }
        // Determine ratee: dev rates pro, or pro rates dev
        Long rateeId;
        if (s.getDeveloper() != null && s.getDeveloper().getId().equals(raterId)) {
            if (s.getProfessional() == null) throw ApiException.badRequest("Session has no professional");
            rateeId = s.getProfessional().getId();
        } else if (s.getProfessional() != null && s.getProfessional().getId().equals(raterId)) {
            rateeId = s.getDeveloper().getId();
        } else {
            throw ApiException.forbidden("Not a participant");
        }

        if (reviews.findBySessionId(sessionId).isPresent()) {
            throw ApiException.conflict("Already reviewed");
        }

        Review r = new Review();
        r.setSessionId(sessionId);
        r.setRaterId(raterId);
        r.setRateeId(rateeId);
        r.setRating(dto.rating().shortValue());
        r.setBody(dto.body());
        r = reviews.save(r);

        recomputeProfessionalRating(rateeId);

        User rater = users.findById(raterId).orElse(null);
        notifications.notify(
            rateeId,
            NotificationType.REVIEW_RECEIVED,
            (rater == null ? "Someone" : rater.getName()) + " left you a review",
            dto.rating() + "-star review for session #" + sessionId,
            "/profile/me"
        );
        return toDto(r);
    }

    @Transactional(readOnly = true)
    public Page<ReviewDto> listForProfessional(Long professionalId, int page, int size) {
        return reviews
            .findByRateeIdOrderByCreatedAtDesc(professionalId, PageRequest.of(page, size))
            .map(this::toDto);
    }

    /* ─────────────── helpers ─────────────── */

    private void recomputeProfessionalRating(Long professionalId) {
        var all = reviews.findByRateeIdOrderByCreatedAtDesc(professionalId);
        if (all.isEmpty()) return;
        double sum = all.stream().mapToInt(Review::getRating).sum();
        BigDecimal avg = BigDecimal.valueOf(sum / all.size()).setScale(2, RoundingMode.HALF_UP);
        proProfiles.findById(professionalId).ifPresent(p -> {
            p.setRatingAvg(avg);
            p.setReviewCount(all.size());
            proProfiles.save(p);
        });
    }

    private ReviewDto toDto(Review r) {
        User rater = users.findById(r.getRaterId()).orElse(null);
        return new ReviewDto(
            r.getId(),
            r.getSessionId(),
            r.getRaterId(),
            rater == null ? null : rater.getName(),
            rater == null ? null : rater.getAvatarUrl(),
            r.getRateeId(),
            r.getRating() == null ? null : r.getRating().intValue(),
            r.getBody(),
            r.getCreatedAt()
        );
    }
}
