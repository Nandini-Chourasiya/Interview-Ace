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
        // Determine ratee — each participant may leave exactly one review per
        // session. Two shapes are reviewable:
        //   • professional session: developer <-> professional
        //   • stranger-match session: developer <-> stranger opponent (peers)
        Long devId = s.getDeveloper() == null ? null : s.getDeveloper().getId();
        Long proId = s.getProfessional() == null ? null : s.getProfessional().getId();
        Long oppId = s.getStrangerOpponent() == null ? null : s.getStrangerOpponent().getId();

        Long rateeId;
        // Only a review OF a professional feeds their public rating average; a
        // professional rating a developer, and both peers of a stranger match,
        // never touch any aggregate.
        boolean proIsRatee = false;
        if (proId != null) {
            if (raterId.equals(devId)) { rateeId = proId; proIsRatee = true; }
            else if (raterId.equals(proId)) { rateeId = devId; }
            else throw ApiException.forbidden("Not a participant");
        } else if (oppId != null) {
            if (raterId.equals(devId)) rateeId = oppId;
            else if (raterId.equals(oppId)) rateeId = devId;
            else throw ApiException.forbidden("Not a participant");
        } else {
            throw ApiException.badRequest("This session type can't be reviewed");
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

        // Feedback aimed AT a person (the developer from a pro, or either peer
        // of a stranger match) is emailed to them alongside the in-app
        // notification, so they get the suggestions even off-platform. A review
        // OF a professional stays on their public profile only.
        if (!proIsRatee) {
            users.findById(rateeId).ifPresent(ratee -> mailer.send(
                ratee.getEmail(),
                "Session feedback from " + raterName,
                "Hi " + ratee.getName() + ",\n\n"
                    + raterName + " rated your session #" + sessionId + ": "
                    + dto.rating() + "/5.\n"
                    + (dto.body() == null || dto.body().isBlank()
                        ? ""
                        : "\nFeedback for you:\n" + dto.body().trim() + "\n")
                    + "\nYou can also see this on your My Sessions page.\n\n"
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
            || (s.getProfessional() != null && s.getProfessional().getId().equals(userId))
            || (s.getStrangerOpponent() != null && s.getStrangerOpponent().getId().equals(userId));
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
