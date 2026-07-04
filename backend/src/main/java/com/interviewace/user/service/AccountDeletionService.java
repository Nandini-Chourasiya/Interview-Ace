package com.interviewace.user.service;

import com.interviewace.common.ApiException;
import com.interviewace.common.mail.Mailer;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.User;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Permanently deletes a user account and all data it owns: sessions,
 * AI reports, transcripts, reviews, payments, booking requests, community
 * posts/comments, GD activity, XP history and auth tokens. Rows owned by
 * OTHER users that merely reference this one (their stranger sessions,
 * their sessions where this user was the professional) are detached, not
 * destroyed. Profile rows, notifications, votes, badges and refresh tokens
 * cascade at the database level when the users row is removed.
 */
@Service
public class AccountDeletionService {

    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);

    private final UserRepository users;
    private final EntityManager em;
    private final Mailer mailer;

    public AccountDeletionService(UserRepository users, EntityManager em, Mailer mailer) {
        this.users = users;
        this.em = em;
        this.mailer = mailer;
    }

    @Transactional
    public void deleteAccount(Long userId) {
        User user = users.findById(userId)
            .orElseThrow(() -> ApiException.notFound("User"));
        String email = user.getEmail();
        String name = user.getName();

        // Financial + review records naming this user
        exec("DELETE FROM payment WHERE payer_id = :id OR payee_id = :id", userId);
        exec("DELETE FROM payout WHERE professional_id = :id", userId);
        exec("DELETE FROM review WHERE rater_id = :id OR ratee_id = :id", userId);

        // Sessions: detach where this user was a counterpart on someone else's
        // session, delete the ones they own (reports/messages cascade).
        exec("UPDATE mock_session SET stranger_opponent_id = NULL WHERE stranger_opponent_id = :id", userId);
        exec("UPDATE mock_session SET professional_id = NULL WHERE professional_id = :id AND developer_id <> :id", userId);
        exec("DELETE FROM mock_session WHERE developer_id = :id", userId);

        // Booking requests involving the user (detach surviving sessions first)
        exec("UPDATE mock_session SET request_id = NULL WHERE request_id IN "
            + "(SELECT id FROM session_request WHERE developer_id = :id OR professional_id = :id)", userId);
        exec("DELETE FROM session_request WHERE developer_id = :id OR professional_id = :id", userId);

        // Community content (tags/comments/votes on own posts cascade)
        exec("DELETE FROM post_comment WHERE author_id = :id", userId);
        exec("DELETE FROM post WHERE author_id = :id", userId);

        // Group discussion activity (hosted rooms cascade their content)
        exec("DELETE FROM gd_message WHERE user_id = :id", userId);
        exec("DELETE FROM gd_participant WHERE user_id = :id", userId);
        exec("DELETE FROM gd_room WHERE host_id = :id", userId);

        // XP history + one-time auth tokens (refresh tokens cascade)
        exec("DELETE FROM xp_event WHERE user_id = :id", userId);
        exec("DELETE FROM auth_token WHERE user_id = :id", userId);

        // The users row itself — cascades profiles, skills, languages,
        // availability, notifications, post votes, badges, refresh tokens.
        users.delete(user);
        log.info("Deleted account {} ({})", userId, email);

        mailer.send(
            email,
            "Your InterviewAce account has been deleted",
            "Hi " + name + ",\n\n"
                + "Your InterviewAce account and all associated data — sessions, reports, "
                + "messages and payment history — have been permanently deleted.\n\n"
                + "If this wasn't you, contact support immediately.\n\n"
                + "— InterviewAce"
        );
    }

    private void exec(String sql, Long userId) {
        em.createNativeQuery(sql).setParameter("id", userId).executeUpdate();
    }
}
