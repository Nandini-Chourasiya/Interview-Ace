package com.interviewace.user;

import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.payment.dto.EarningsDto;
import com.interviewace.payment.service.PaymentService;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import com.interviewace.user.dto.UserStatsDto;
import com.interviewace.xp.EarnedBadgeRepository;
import com.interviewace.xp.dto.LeaderboardEntryDto;
import com.interviewace.xp.service.LeaderboardService;
import com.interviewace.xp.service.XpService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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

    public StatsService(UserRepository users,
                        DeveloperProfileRepository devProfiles,
                        ProfessionalProfileRepository proProfiles,
                        EarnedBadgeRepository earnedBadges,
                        LeaderboardService leaderboard,
                        NotificationService notifications,
                        PaymentService payments) {
        this.users = users;
        this.devProfiles = devProfiles;
        this.proProfiles = proProfiles;
        this.earnedBadges = earnedBadges;
        this.leaderboard = leaderboard;
        this.notifications = notifications;
        this.payments = payments;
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
            int badges = earnedBadges.findByUserId(userId).size();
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
            return UserStatsDto.forProfessional(
                e.totalEarnedPaise() == null ? 0L : e.totalEarnedPaise(),
                e.thisMonthPaise() == null ? 0L : e.thisMonthPaise(),
                rating, reviews, unread);
        }

        // Admin / fallback
        return new UserStatsDto(u.getRole().name(),
            null, null, null, null, null, null, null, null, null, null,
            unread, null, null, null, null);
    }
}
