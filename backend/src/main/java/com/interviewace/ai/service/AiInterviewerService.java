package com.interviewace.ai.service;

import com.interviewace.ai.AiReportRepository;
import com.interviewace.ai.MockSessionRepository;
import com.interviewace.ai.SessionMessageRepository;
import com.interviewace.ai.config.AiProperties;
import com.interviewace.ai.domain.*;
import com.interviewace.ai.dto.*;
import com.interviewace.common.ApiException;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class AiInterviewerService {

    private static final org.slf4j.Logger log =
        org.slf4j.LoggerFactory.getLogger(AiInterviewerService.class);

    private static final int DEFAULT_QUESTION_COUNT = 5;

    private final MockSessionRepository sessions;
    private final SessionMessageRepository messages;
    private final AiReportRepository reports;
    private final UserRepository users;
    private final AnthropicClient anthropic;
    private final GeminiClient gemini;
    private final MockAiProvider mockProvider;
    private final AiProperties props;
    private final AiReportService reportService;

    public AiInterviewerService(MockSessionRepository sessions,
                                SessionMessageRepository messages,
                                AiReportRepository reports,
                                UserRepository users,
                                AnthropicClient anthropic,
                                GeminiClient gemini,
                                MockAiProvider mockProvider,
                                AiProperties props,
                                AiReportService reportService) {
        this.sessions = sessions;
        this.messages = messages;
        this.reports = reports;
        this.users = users;
        this.anthropic = anthropic;
        this.gemini = gemini;
        this.mockProvider = mockProvider;
        this.props = props;
        this.reportService = reportService;
    }

    /* ─────── Start a new AI session ─────── */
    public AiTurnResponse start(Long userId, StartAiSessionRequest req) {
        User user = users.findById(userId)
            .orElseThrow(() -> ApiException.notFound("User"));
        if (user.getRole() != Role.DEVELOPER) {
            throw ApiException.forbidden("Only developers can start AI interviews");
        }

        int totalQuestions = req.questionCount() == null ? DEFAULT_QUESTION_COUNT : req.questionCount();

        MockSession s = new MockSession();
        s.setSessionType(SessionType.AI);
        s.setDeveloper(user);
        s.setDomain(req.domain());
        s.setTargetLevel(req.targetLevel());
        s.setDifficulty(req.difficulty() == null ? "MEDIUM" : req.difficulty());
        s.setMode("TEXT");
        s.setStatus(SessionStatus.IN_PROGRESS);
        s.setStartedAt(Instant.now());
        s.setDurationMin(totalQuestions * 5); // rough estimate, 5 min/question

        s = sessions.save(s);

        // Generate the first question
        String firstQuestion = generateQuestion(s, List.of(), 1, totalQuestions);
        messages.save(new SessionMessage(s.getId(), MessageSender.AI, firstQuestion));

        return new AiTurnResponse(s.getId(), 1, totalQuestions, firstQuestion, false);
    }

    /* ─────── Submit user answer and get the next question ─────── */
    public AiTurnResponse answer(Long userId, Long sessionId, AnswerRequest req) {
        MockSession s = loadOwnedSession(userId, sessionId);
        if (s.getStatus() != SessionStatus.IN_PROGRESS) {
            throw ApiException.badRequest("Session is not in progress");
        }

        // Save the user's answer
        messages.save(new SessionMessage(sessionId, MessageSender.USER, req.answer()));

        int totalQuestions = totalQuestionsFor(s);
        List<SessionMessage> transcript = messages.findBySessionIdOrderByCreatedAtAsc(sessionId);
        long aiQuestionsAsked = transcript.stream().filter(m -> m.getSender() == MessageSender.AI).count();

        // If we just answered the last question, mark the session as done.
        if (aiQuestionsAsked >= totalQuestions) {
            // Finishing left to the /end call so report generation is explicit
            return new AiTurnResponse(sessionId, (int) aiQuestionsAsked, totalQuestions, null, true);
        }

        int nextQuestionNumber = (int) aiQuestionsAsked + 1;
        String nextQuestion = generateQuestion(s, transcript, nextQuestionNumber, totalQuestions);
        messages.save(new SessionMessage(sessionId, MessageSender.AI, nextQuestion));

        return new AiTurnResponse(sessionId, nextQuestionNumber, totalQuestions, nextQuestion, false);
    }

    /* ─────── End the session and trigger report generation ─────── */
    public AiReportResponse end(Long userId, Long sessionId) {
        MockSession s = loadOwnedSession(userId, sessionId);
        if (s.getStatus() == SessionStatus.COMPLETED && reports.existsById(sessionId)) {
            return reportService.toResponse(reports.findById(sessionId).orElseThrow());
        }
        s.setStatus(SessionStatus.COMPLETED);
        s.setEndedAt(Instant.now());
        sessions.save(s);

        return reportService.generate(s);
    }

    /* ─────── Fetch a session (with transcript) ─────── */
    @Transactional(readOnly = true)
    public AiSessionDetail detail(Long userId, Long sessionId) {
        MockSession s = loadOwnedSession(userId, sessionId);
        var transcript = messages.findBySessionIdOrderByCreatedAtAsc(sessionId)
            .stream().map(TranscriptMessageDto::from).toList();
        return AiSessionDetail.of(s, totalQuestionsFor(s), reports.existsById(sessionId), transcript);
    }

    /* ─────── User's AI interview history ─────── */
    @Transactional(readOnly = true)
    public Page<SessionSummary> history(Long userId, int page, int size) {
        Page<MockSession> all = sessions.findByDeveloperIdAndSessionTypeOrderByCreatedAtDesc(
            userId, SessionType.AI, PageRequest.of(page, size));
        return all.map(s -> {
            AiReport report = reports.findById(s.getId()).orElse(null);
            return SessionSummary.of(s, report);
        });
    }

    /* ───────────────────────── helpers ───────────────────────── */

    private MockSession loadOwnedSession(Long userId, Long sessionId) {
        MockSession s = sessions.findById(sessionId)
            .orElseThrow(() -> ApiException.notFound("Session"));
        if (s.getSessionType() != SessionType.AI || !s.getDeveloper().getId().equals(userId)) {
            throw ApiException.forbidden("Not your session");
        }
        return s;
    }

    private int totalQuestionsFor(MockSession s) {
        // Stored in duration_min as questions * 5; reverse it back.
        Integer d = s.getDurationMin();
        if (d == null || d <= 0) return DEFAULT_QUESTION_COUNT;
        return Math.max(3, d / 5);
    }

    private String generateQuestion(MockSession s, List<SessionMessage> transcript, int qNum, int total) {
        String system = AiPrompts.systemPrompt(s.getDomain(), s.getTargetLevel(), s.getDifficulty());
        List<Map<String, String>> msgs = AiPrompts.buildMessagesForNextQuestion(transcript, qNum, total);
        // Provider priority: Gemini → Anthropic → mock
        if (props.useRealGemini()) {
            try { return gemini.complete(system, msgs); }
            catch (Exception e) { log.warn("Gemini question generation failed (session {}, q{}): {}", s.getId(), qNum, e.getMessage()); }
        }
        if (props.useRealAnthropic()) {
            try { return anthropic.complete(system, msgs); }
            catch (Exception e) { log.warn("Anthropic question generation failed (session {}, q{}): {}", s.getId(), qNum, e.getMessage()); }
        }
        if (props.useRealAi()) {
            log.error("AI providers configured but all failed — falling back to MOCK question (session {}, q{})", s.getId(), qNum);
        }
        return mockProvider.nextQuestion(s.getDomain(), qNum, transcript);
    }
}
