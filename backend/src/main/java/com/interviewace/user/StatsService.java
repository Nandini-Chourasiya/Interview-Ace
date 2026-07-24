package com.interviewace.user;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.payment.dto.EarningsDto;
import com.interviewace.payment.service.PaymentService;
import com.interviewace.session.SessionRequestRepository;
import com.interviewace.session.domain.RequestStatus;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import com.interviewace.user.dto.UserStatsDto;
import com.interviewace.xp.EarnedBadgeRepository;
import com.interviewace.xp.domain.EarnedBadge;
import com.interviewace.xp.dto.LeaderboardEntryDto;
import com.interviewace.xp.service.LeaderboardService;
import com.interviewace.xp.service.XpService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;

@Service
@Transactional(readOnly = true)
public class StatsService {

    private final UserRepository users;
    private final DeveloperProfileRepository devProfiles;
    private final ProfessionalProfileRepository proProfiles;
    private final EarnedBadgeRepository earnedBadges;
    private final LeaderboardService leaderboard;
    private final NotificationService notifications;
    private final PaymentService payments;
    private final MockSessionRepository sessions;
    private final SessionRequestRepository requests;

    public StatsService(UserRepository users,
                        DeveloperProfileRepository devProfiles,
                        ProfessionalProfileRepository proProfiles,
                        EarnedBadgeRepository earnedBadges,
                        LeaderboardService leaderboard,
                        NotificationService notifications,
                        PaymentService payments,
                        MockSessionRepository sessions,
                        SessionRequestRepository requests) {
        this.users = users;
        this.devProfiles = devProfiles;
        this.proProfiles = proProfiles;
        this.earnedBadges = earnedBadges;
        this.leaderboard = leaderboard;
        this.notifications = notifications;
        this.payments = payments;
        this.sessions = sessions;
        this.requests = requests;
    }

    public UserStatsDto statsFor(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        long unread = notifications.unreadCount(userId);

        if (u.getRole() == Role.DEVELOPER) {
            DeveloperProfile p = devProfiles.findById(userId).orElse(null);
            int xp = p == null || p.getXp() == null ? 0 : p.getXp();
            int level = p == null || p.getLevel() == null ? 1 : p.getLevel();
            int xpToNext = XpService.xpToNextLevel(xp);

            // XP earned within current level + XP threshold for current level
            int cumulative = 0;
            for (int i = 1; i < level; i++) cumulative += i * 200;
            int xpInLevel = xp - cumulative;
            int xpForLevel = level * 200;

            int streak = p == null || p.getStreakDays() == null ? 0 : p.getStreakDays();
            int totalSessions = p == null || p.getTotalSessions() == null ? 0 : p.getTotalSessions();
            // Total earned achievements, counting repeatable badges by how many
            // times they were earned (e.g. 30-Day Streak ×4 counts as 4), not
            // just the number of distinct badge types.
            int badges = earnedBadges.findByUserId(userId).stream()
                .mapToInt(EarnedBadge::getTimesEarned).sum();
            LeaderboardEntryDto myRank = leaderboard.myEntry(userId, null);
            String domain = p == null ? null : p.getDomain();

            return UserStatsDto.forDeveloper(xp, level, xpToNext, xpInLevel, xpForLevel,
                streak, totalSessions, badges, myRank, domain, unread);
        }

        if (u.getRole() == Role.PROFESSIONAL) {
            ProfessionalProfile pp = proProfiles.findById(userId).orElse(null);
            EarningsDto e = payments.earnings(userId);
            int rating = pp == null || pp.getRatingAvg() == null ? 0
                : pp.getRatingAvg().multiply(java.math.BigDecimal.valueOf(100)).intValue();
            int reviews = pp == null || pp.getReviewCount() == null ? 0 : pp.getReviewCount();

            // Live, DB-derived practice numbers — nothing here is hardcoded.
            long totalSessions = sessions.countByProfessionalId(userId);
            long completed = sessions.countByProfessionalIdAndStatus(userId, SessionStatus.COMPLETED);
            long accepted = requests.countByProfessionalIdAndStatus(userId, RequestStatus.ACCEPTED);
            long received = requests.countByProfessionalId(userId);
            long pendingReqs = requests.countByProfessionalIdAndStatus(userId, RequestStatus.PENDING);
            Integer completionRate = accepted == 0 ? null
                : (int) Math.min(100, Math.round(completed * 100.0 / accepted));
            Integer responseRate = received == 0 ? null
                : (int) Math.round((received - pendingReqs) * 100.0 / received);

            // "This month" follows the schedule grid's timezone (IST).
            ZoneId zone = ZoneId.of("Asia/Kolkata");
            YearMonth month = YearMonth.now(zone);
            Instant monthStart = month.atDay(1).atStartOfDay(zone).toInstant();
            Instant monthEnd = month.plusMonths(1).atDay(1).atStartOfDay(zone).toInstant();
            long thisMonthSessions = sessions.countByProfessionalIdAndScheduledAtBetween(userId, monthStart, monthEnd);

            return UserStatsDto.forProfessional(
                e.totalEarnedPaise() == null ? 0L : e.totalEarnedPaise(),
                e.thisMonthPaise() == null ? 0L : e.thisMonthPaise(),
                rating, reviews, unread,
                e.pendingPayoutPaise() == null ? 0L : e.pendingPayoutPaise(),
                e.lastMonthPaise() == null ? 0L : e.lastMonthPaise(),
                (int) totalSessions, (int) thisMonthSessions,
                (int) completed, (int) accepted,
                completionRate, responseRate);
        }

        // Admin / fallback
        return new UserStatsDto(u.getRole().name(),
            null, null, null, null, null, null, null, null, null, null,
            unread, null, null, null, null,
            null, null, null, null, null, null, null);
    }
}
