package com.interviewace.session.service;

import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionStatus;
import com.interviewace.ai.domain.SessionType;
import com.interviewace.common.ApiException;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.session.SessionRequestRepository;
import com.interviewace.session.domain.RequestStatus;
import com.interviewace.session.domain.SessionRequest;
import com.interviewace.session.dto.AcceptRequestDto;
import com.interviewace.session.dto.CreateRequestDto;
import com.interviewace.session.dto.RequestSummaryDto;
import com.interviewace.user.ProfessionalProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.ProfessionalProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional
public class BookingService {

    private final SessionRequestRepository requests;
    private final MockSessionRepository sessions;
    private final UserRepository users;
    private final ProfessionalProfileRepository proProfiles;
    private final NotificationService notifications;
    private final com.interviewace.common.mail.Mailer mailer;
    private final com.interviewace.user.service.AvailabilityService availability;
    private final SecureRandom random = new SecureRandom();

    public BookingService(SessionRequestRepository requests,
                          MockSessionRepository sessions,
                          UserRepository users,
                          ProfessionalProfileRepository proProfiles,
                          NotificationService notifications,
                          com.interviewace.common.mail.Mailer mailer,
                          com.interviewace.user.service.AvailabilityService availability) {
        this.requests = requests;
        this.sessions = sessions;
        this.users = users;
        this.proProfiles = proProfiles;
        this.notifications = notifications;
        this.mailer = mailer;
        this.availability = availability;
    }

    /* ─── Developer creates request ─── */
    public RequestSummaryDto create(Long developerId, CreateRequestDto dto) {
        User dev = users.findById(developerId).orElseThrow(() -> ApiException.notFound("Developer"));
        if (dev.getRole() != Role.DEVELOPER) {
            throw ApiException.forbidden("Only developers can request sessions");
        }
        User pro = users.findById(dto.professionalId())
            .orElseThrow(() -> ApiException.notFound("Professional"));
        if (pro.getRole() != Role.PROFESSIONAL) {
            throw ApiException.badRequest("Target user is not a professional");
        }
        // Unapproved professionals are invisible in search; a direct API call
        // must not be able to book them either.
        boolean proVerified = proProfiles.findById(pro.getId())
            .map(ProfessionalProfile::isVerified).orElse(false);
        if (!proVerified) {
            throw ApiException.notFound("Professional");
        }

        SessionRequest req = new SessionRequest();
        req.setDeveloperId(developerId);
        req.setProfessionalId(pro.getId());
        req.setDomain(dto.domain());
        req.setDurationMin(dto.durationMin() == null ? 45 : dto.durationMin());
        req.setMessage(dto.message());
        req.setStatus(RequestStatus.PENDING);
        if (dto.proposedSlots() != null && !dto.proposedSlots().isEmpty()) {
            req.setProposedSlots(dto.proposedSlots().stream()
                .map(Instant::toString).collect(Collectors.joining(",")));
        }
        req = requests.save(req);
        notifications.notify(
            pro.getId(),
            NotificationType.BOOKING_REQUEST_INCOMING,
            "New session request from " + dev.getName(),
            dev.getName() + " requested a " + req.getDurationMin() + "-min " + req.getDomain() + " session.",
            "/requests/" + req.getId()
        );
        return toSummary(req);
    }

    /* ─── Professional accepts → creates MockSession ─── */
    public RequestSummaryDto accept(Long professionalId, Long requestId, AcceptRequestDto dto) {
        SessionRequest req = loadAndValidatePro(professionalId, requestId);
        if (req.getStatus() != RequestStatus.PENDING) {
            throw ApiException.badRequest("Request already " + req.getStatus());
        }

        req.setStatus(RequestStatus.ACCEPTED);
        req.setChosenSlot(dto.chosenSlot());
        req.setDecidedAt(Instant.now());
        requests.save(req);

        // Create the actual mock_session
        MockSession s = new MockSession();
        s.setSessionType(SessionType.PROFESSIONAL);
        s.setDeveloper(users.findById(req.getDeveloperId()).orElseThrow());
        s.setProfessional(users.findById(professionalId).orElseThrow());
        s.setRequestId(req.getId());
        s.setDomain(req.getDomain());
        s.setMode(dto.mode() == null ? "TEXT" : dto.mode().toUpperCase());
        s.setCameraEnabled("VIDEO".equalsIgnoreCase(dto.mode()));
        s.setScheduledAt(dto.chosenSlot());
        s.setStatus(SessionStatus.SCHEDULED);
        s.setRoomCode(generateRoomCode());
        s.setDurationMin(req.getDurationMin());
        sessions.save(s);

        // Lock the schedule cell this booking landed on — otherwise the
        // Schedule page never reflects real bookings (always "0 booked")
        // and the professional could double-book or edit the slot away.
        availability.markBooked(professionalId, dto.chosenSlot());

        User pro = users.findById(professionalId).orElseThrow();
        notifications.notify(
            req.getDeveloperId(),
            NotificationType.BOOKING_REQUEST_ACCEPTED,
            pro.getName() + " accepted your request",
            "Scheduled for " + dto.chosenSlot() + ". Mode: " + s.getMode() + ".",
            "/sessions/" + s.getId()
        );
        users.findById(req.getDeveloperId()).ifPresent(d -> mailer.send(d.getEmail(),
            "Your session with " + pro.getName() + " is confirmed",
            "Hi " + d.getName() + ". " + pro.getName() + " accepted your booking. "
            + "It's scheduled for " + dto.chosenSlot() + " (" + req.getDurationMin() + " min). "
            + "You can join from My Sessions when it starts."));
        return toSummary(req);
    }

    /* ─── Professional rejects ─── */
    public RequestSummaryDto reject(Long professionalId, Long requestId) {
        SessionRequest req = loadAndValidatePro(professionalId, requestId);
        if (req.getStatus() != RequestStatus.PENDING) {
            throw ApiException.badRequest("Request already " + req.getStatus());
        }
        req.setStatus(RequestStatus.REJECTED);
        req.setDecidedAt(Instant.now());
        SessionRequest saved = requests.save(req);
        User pro = users.findById(professionalId).orElseThrow();
        notifications.notify(
            req.getDeveloperId(),
            NotificationType.BOOKING_REQUEST_REJECTED,
            pro.getName() + " declined your request",
            "Try another professional or propose new slots.",
            "/requests/" + req.getId()
        );
        users.findById(req.getDeveloperId()).ifPresent(d -> mailer.send(d.getEmail(),
            "Your booking request was declined",
            "Hi " + d.getName() + ". " + pro.getName()
            + " couldn't take this session. Browse other professionals to rebook."));
        return toSummary(saved);
    }

    /* ─── Developer cancels own pending request ─── */
    public RequestSummaryDto cancel(Long developerId, Long requestId) {
        SessionRequest req = requests.findById(requestId)
            .orElseThrow(() -> ApiException.notFound("Request"));
        if (!req.getDeveloperId().equals(developerId)) {
            throw ApiException.forbidden("Not your request");
        }
        if (req.getStatus() != RequestStatus.PENDING) {
            throw ApiException.badRequest("Cannot cancel — already " + req.getStatus());
        }
        req.setStatus(RequestStatus.CANCELLED);
        req.setDecidedAt(Instant.now());
        return toSummary(requests.save(req));
    }

    /* ─── List incoming (pro side) ─── */
    @Transactional(readOnly = true)
    public Page<RequestSummaryDto> incoming(Long professionalId, int page, int size) {
        return requests
            .findByProfessionalIdOrderByCreatedAtDesc(professionalId, PageRequest.of(page, size))
            .map(this::toSummary);
    }

    /* ─── List outgoing (dev side) ─── */
    @Transactional(readOnly = true)
    public Page<RequestSummaryDto> outgoing(Long developerId, int page, int size) {
        return requests
            .findByDeveloperIdOrderByCreatedAtDesc(developerId, PageRequest.of(page, size))
            .map(this::toSummary);
    }

    @Transactional(readOnly = true)
    public RequestSummaryDto detail(Long userId, Long requestId) {
        SessionRequest req = requests.findById(requestId)
            .orElseThrow(() -> ApiException.notFound("Request"));
        if (!req.getDeveloperId().equals(userId) && !req.getProfessionalId().equals(userId)) {
            throw ApiException.forbidden("Not a participant");
        }
        return toSummary(req);
    }

    /* ─────────────── helpers ─────────────── */

    private SessionRequest loadAndValidatePro(Long professionalId, Long requestId) {
        SessionRequest req = requests.findById(requestId)
            .orElseThrow(() -> ApiException.notFound("Request"));
        if (!req.getProfessionalId().equals(professionalId)) {
            throw ApiException.forbidden("Not your request");
        }
        // A professional can only act on requests once an admin approved them.
        boolean verified = proProfiles.findById(professionalId)
            .map(ProfessionalProfile::isVerified).orElse(false);
        if (!verified) {
            throw ApiException.forbidden("Your profile is pending admin approval");
        }
        return req;
    }

    private RequestSummaryDto toSummary(SessionRequest r) {
        Map<Long, User> userMap = users.findAllById(List.of(r.getDeveloperId(), r.getProfessionalId()))
            .stream().collect(Collectors.toMap(User::getId, u -> u));
        User dev = userMap.get(r.getDeveloperId());
        User pro = userMap.get(r.getProfessionalId());
        return new RequestSummaryDto(
            r.getId(),
            r.getDeveloperId(),
            dev == null ? null : dev.getName(),
            dev == null ? null : dev.getAvatarUrl(),
            r.getProfessionalId(),
            pro == null ? null : pro.getName(),
            pro == null ? null : pro.getAvatarUrl(),
            r.getDomain(),
            r.getDurationMin(),
            r.getMessage(),
            r.getStatus(),
            parseSlots(r.getProposedSlots()),
            r.getChosenSlot(),
            r.getCreatedAt(),
            r.getDecidedAt()
        );
    }

    private List<java.time.Instant> parseSlots(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        return java.util.Arrays.stream(csv.split(","))
            .map(String::trim).filter(s -> !s.isBlank())
            .map(s -> { try { return java.time.Instant.parse(s); } catch (Exception e) { return null; } })
            .filter(java.util.Objects::nonNull)
            .toList();
    }

    private String generateRoomCode() {
        byte[] bytes = new byte[8];
        random.nextBytes(bytes);
        return "rm-" + HexFormat.of().formatHex(bytes);
    }
}
