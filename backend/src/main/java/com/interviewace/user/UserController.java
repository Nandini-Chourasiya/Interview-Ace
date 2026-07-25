package com.interviewace.user;

import com.interviewace.files.FileStorageService;
import com.interviewace.notification.NotificationPreferenceService;
import com.interviewace.notification.dto.NotificationPreferenceDto;
import com.interviewace.security.CurrentUser;
import com.interviewace.user.dto.AvailabilityDto;
import com.interviewace.user.dto.MeResponse;
import com.interviewace.user.dto.UpdateProfileRequest;
import com.interviewace.user.dto.UserStatsDto;
import com.interviewace.user.service.AvailabilityService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping("/api/me")
@PreAuthorize("isAuthenticated()")
public class UserController {

    private final UserService userService;
    private final FileStorageService files;
    private final StatsService stats;
    private final AvailabilityService availability;
    private final com.interviewace.user.service.AccountDeletionService accountDeletion;
    private final NotificationPreferenceService notificationPreferences;

    public UserController(UserService userService, FileStorageService files, StatsService stats,
                          AvailabilityService availability,
                          com.interviewace.user.service.AccountDeletionService accountDeletion,
                          NotificationPreferenceService notificationPreferences) {
        this.userService = userService;
        this.files = files;
        this.stats = stats;
        this.availability = availability;
        this.accountDeletion = accountDeletion;
        this.notificationPreferences = notificationPreferences;
    }

    @GetMapping("/notification-preferences")
    public NotificationPreferenceDto getNotificationPreferences() {
        return notificationPreferences.get(CurrentUser.id());
    }

    @PutMapping("/notification-preferences")
    public NotificationPreferenceDto updateNotificationPreferences(@RequestBody NotificationPreferenceDto body) {
        return notificationPreferences.update(CurrentUser.id(), body);
    }

    @GetMapping
    public MeResponse me() {
        return userService.me(CurrentUser.id());
    }

    @GetMapping("/stats")
    public UserStatsDto stats() {
        return stats.statsFor(CurrentUser.id());
    }

    @PutMapping("/profile")
    public MeResponse updateProfile(@Valid @RequestBody UpdateProfileRequest req) {
        return userService.updateProfile(CurrentUser.id(), req);
    }

    @PostMapping(value = "/avatar", consumes = "multipart/form-data")
    public Map<String, String> uploadAvatar(@RequestParam("file") MultipartFile file) {
        Long uid = CurrentUser.id();
        String url = files.saveAvatar(uid, file);
        userService.updateAvatarUrl(uid, url);
        return Map.of("avatarUrl", url);
    }

    /**
     * Uploads a résumé to private storage. Returns the authenticated endpoint it
     * can be read from — never a public object URL.
     */
    @PostMapping(value = "/resume", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('DEVELOPER')")
    public Map<String, String> uploadResume(@RequestParam("file") MultipartFile file) {
        Long uid = CurrentUser.id();
        userService.updateResumePath(uid, files.saveResume(uid, file));
        return Map.of("resumeUrl", "/api/me/resume");
    }

    /** Streams the caller's own résumé. Owner-only by construction. */
    @GetMapping("/resume")
    @PreAuthorize("hasRole('DEVELOPER')")
    public ResponseEntity<byte[]> myResume() {
        return resumeResponse(files.readPrivateFile(userService.resumeStoredPath(CurrentUser.id())));
    }

    /** Inline so the PDF renders in-browser; never cached, since it is private. */
    private static ResponseEntity<byte[]> resumeResponse(byte[] bytes) {
        return ResponseEntity.ok()
            .header("Content-Disposition", "inline; filename=\"resume.pdf\"")
            .header("Content-Type", "application/pdf")
            .header("Cache-Control", "private, no-store")
            .body(bytes);
    }

    @DeleteMapping("/avatar")
    public void removeAvatar() {
        userService.removeAvatar(CurrentUser.id());
    }

    @PostMapping("/pause")
    public void pause() {
        userService.pause(CurrentUser.id(), 7);
    }

    @DeleteMapping
    public void deleteAccount() {
        accountDeletion.deleteAccount(CurrentUser.id());
    }

    // ─── Weekly availability (professionals) ─────────────────────────────────

    @GetMapping("/availability")
    public AvailabilityDto getAvailability() {
        return availability.getFor(CurrentUser.id());
    }

    @PutMapping("/availability")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public AvailabilityDto saveAvailability(@RequestBody AvailabilityDto body) {
        return availability.replaceFor(CurrentUser.id(), body);
    }
}
