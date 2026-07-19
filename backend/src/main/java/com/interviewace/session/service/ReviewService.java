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


@Service
@Transactional
public class ReviewService {

    private final ReviewRepository reviews;
    private final MockSessionRepository sessions;
    private final UserRepository users;
    private final ProfessionalProfileRepository proProfiles;
    private final NotificationService notifications;
    private final com.interviewace.common.mail.Mailer mailer;

    public ReviewService(ReviewRepository reviews,
                         MockSessionRepository sessions,
                         UserRepository users,
                         ProfessionalProfileRepository proProfiles,
                         NotificationService notifications,
                         com.interviewace.common.mail.Mailer mailer) {
        this.reviews = reviews;
        this.sessions = sessions;
        this.users = users;
        this.proProfiles = proProfiles;
        this.notifications = notifications;
        this.mailer = mailer;
    }

    public ReviewDto create(Long raterId, Long sessionId, CreateReviewDto dto) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        if (s.getStatus() != SessionStatus.COMPLETED) {
            throw ApiException.badRequest("Can only review completed sessions");
        }
        // Determine ratee: dev rates pro, or pro rates dev — each participant
        // may leave exactly one review per session.
        Long rateeId;
        boolean proIsRatee;
        if (s.getDeveloper() != null && s.getDeveloper().getId().equals(raterId)) {
            if (s.getProfessional() == null) throw ApiException.badRequest("Session has no professional");
            rateeId = s.getProfessional().getId();
            proIsRatee = true;
        } else if (s.getProfessional() != null && s.getProfessional().getId().equals(raterId)) {
            rateeId = s.getDeveloper().getId();
            proIsRatee = false;
        } else {
            throw ApiException.forbidden("Not a participant");
        }

        if (reviews.findBySessionIdAndRaterId(sessionId, raterId).isPresent()) {
            throw ApiException.conflict("You already reviewed this session");
        }

        Review r = new Review();
        r.setSessionId(sessionId);
        r.setRaterId(raterId);
        r.setRateeId(rateeId);
        r.setRating(dto.rating().shortValue());
        r.setBody(dto.body());
        r = reviews.saveAndFlush(r); // flush so the aggregate UPDATE below sees this review

        // Only reviews OF the professional feed their public rating average —
        // a professional rating a developer must not touch any aggregate.
        if (proIsRatee) {
            recomputeProfessionalRating(rateeId);
        }

        User rater = users.findById(raterId).orElse(null);
        String raterName = rater == null ? "Someone" : rater.getName();
        notifications.notify(
            rateeId,
            NotificationType.REVIEW_RECEIVED,
            raterName + (proIsRatee ? " left you a review" : " left you feedback"),
            dto.rating() + "-star " + (proIsRatee ? "review" : "feedback") + " for session #" + sessionId,
            proIsRatee ? "/profile/me" : "/sessions"
        );

        // The professional's suggestions must reach the developer — email them
        // alongside the in-app notification (visible on My Sessions).
        if (!proIsRatee) {
            users.findById(rateeId).ifPresent(dev -> mailer.send(
                dev.getEmail(),
                "Session feedback from " + raterName,
                "Hi " + dev.getName() + ",\n\n"
                    + raterName + " rated your session #" + sessionId + ": "
                    + dto.rating() + "/5.\n"
                    + (dto.body() == null || dto.body().isBlank()
                        ? ""
                        : "\nSuggestions for you:\n" + dto.body().trim() + "\n")
                    + "\nYou can also see this feedback on your My Sessions page.\n\n"
                    + "— InterviewAce"
            ));
        }
        return toDto(r);
    }

    /**
     * Both reviews (0–2) for a session, visible only to its participants — how
     * the developer reads the professional's suggestions, and how the UI knows
     * who has already reviewed.
     */
    @Transactional(readOnly = true)
    public java.util.List<ReviewDto> listForSession(Long userId, Long sessionId) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        boolean participant =
            (s.getDeveloper() != null && s.getDeveloper().getId().equals(userId))
            || (s.getProfessional() != null && s.getProfessional().getId().equals(userId));
        if (!participant) {
            throw ApiException.forbidden("Not a participant");
        }
        return reviews.findBySessionIdOrderByCreatedAtAsc(sessionId)
            .stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public Page<ReviewDto> listForProfessional(Long professionalId, int page, int size) {
        return reviews
            .findByRateeIdOrderByCreatedAtDesc(professionalId, PageRequest.of(page, size))
            .map(this::toDto);
    }

    /* ─────────────── helpers ─────────────── */

    private void recomputeProfessionalRating(Long professionalId) {
        // Single atomic UPDATE — no entity read-modify-write, so concurrent
        // review submissions can't collide on the profile's @Version and roll
        // back the review that was just inserted.
        proProfiles.recomputeRatingAggregates(professionalId);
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
