package com.interviewace.ai.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.AiReportRepository;
import com.interviewace.ai.SessionMessageRepository;
import com.interviewace.ai.config.AiProperties;
import com.interviewace.ai.domain.AiReport;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionMessage;
import com.interviewace.ai.dto.AiReportResponse;
import com.interviewace.common.ApiException;
import com.interviewace.xp.service.XpService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class AiReportService {

    private static final Logger log = LoggerFactory.getLogger(AiReportService.class);
    private final ObjectMapper mapper = new ObjectMapper();

    private final SessionMessageRepository messages;
    private final AiReportRepository reports;
    private final AnthropicClient anthropic;
    private final GeminiClient gemini;
    private final MockAiProvider mockProvider;
    private final AiProperties props;
    private final XpService xp;
    private final AiConcurrencyGuard aiGuard;

    public AiReportService(SessionMessageRepository messages,
                           AiReportRepository reports,
                           AnthropicClient anthropic,
                           GeminiClient gemini,
                           MockAiProvider mockProvider,
                           AiProperties props,
                           XpService xp,
                           AiConcurrencyGuard aiGuard) {
        this.messages = messages;
        this.reports = reports;
        this.anthropic = anthropic;
        this.gemini = gemini;
        this.mockProvider = mockProvider;
        this.props = props;
        this.xp = xp;
        this.aiGuard = aiGuard;
    }

    public AiReportResponse generate(MockSession session) {
        List<SessionMessage> transcript = messages.findBySessionIdOrderByCreatedAtAsc(session.getId());
        if (transcript.isEmpty()) {
            throw ApiException.badRequest("Cannot generate report for empty session");
        }

        String json = null;
        String systemPrompt = AiPrompts.reportSystemPrompt();
        var promptMessages = AiPrompts.buildMessagesForReport(transcript, session.getDomain(), session.getTargetLevel());

        // Provider priority: Gemini → Anthropic → mock
        if (props.useRealGemini()) {
            try {
                json = stripCodeFences(aiGuard.run(() -> gemini.complete(systemPrompt, promptMessages)));
            } catch (Exception e) {
                log.warn("Gemini report failed, trying next provider: {}", e.getMessage());
            }
        }
        if (json == null && props.useRealAnthropic()) {
            try {
                json = stripCodeFences(aiGuard.run(() -> anthropic.complete(systemPrompt, promptMessages)));
            } catch (Exception e) {
                log.warn("Anthropic report failed, falling back to mock: {}", e.getMessage());
            }
        }
        if (json == null) {
            // Demo scores are dev-only: a fabricated report in production would
            // mislead users about their real performance.
            if (!props.isAllowMock()) {
                log.error("No AI provider available for report generation (session {})", session.getId());
                throw ApiException.serviceUnavailable("Report generation is temporarily unavailable. Your answers are saved — please retry shortly.");
            }
            if (props.useRealAi()) {
                log.error("AI providers configured but report generation failed — falling back to MOCK report (session {})", session.getId());
            }
            json = mockProvider.generateMockReport(transcript, session.getDomain());
        }

        AiReport saved = persistReport(session.getId(), json);

        // Award XP based on overall score: 50 base + (overall/2). e.g. 80→90 XP, 60→80 XP.
        int xpReward = 50 + saved.getOverallScore() / 2;
        xp.awardXp(session.getDeveloper().getId(), xpReward, "ai-interview:" + session.getDomain());

        return toResponse(saved);
    }

    public AiReportResponse toResponse(AiReport r) {
        return new AiReportResponse(
            r.getSessionId(),
            r.getOverallScore(),
            r.getTechnicalScore(),
            r.getCommunicationScore(),
            r.getProblemScore(),
            r.getConfidenceScore(),
            r.getStructureScore(),
            r.getSummary(),
            parseList(r.getStrengthsJson()),
            parseList(r.getWeaknessesJson()),
            parseList(r.getRoadmapJson()),
            r.getGeneratedAt()
        );
    }

    /* ─────────────────────── helpers ─────────────────────── */

    private AiReport persistReport(Long sessionId, String json) {
        try {
            JsonNode n = mapper.readTree(json);
            AiReport r = reports.findById(sessionId).orElseGet(AiReport::new);
            r.setSessionId(sessionId);
            r.setOverallScore(clamp(n.path("overall").asInt(70)));
            r.setTechnicalScore(clamp(n.path("technical").asInt(70)));
            r.setCommunicationScore(clamp(n.path("communication").asInt(70)));
            r.setProblemScore(clamp(n.path("problem").asInt(70)));
            r.setConfidenceScore(clamp(n.path("confidence").asInt(70)));
            r.setStructureScore(clamp(n.path("structure").asInt(70)));
            r.setSummary(truncate(n.path("summary").asText("Interview completed."), 4000));
            r.setStrengthsJson(mapper.writeValueAsString(asList(n.path("strengths"))));
            r.setWeaknessesJson(mapper.writeValueAsString(asList(n.path("weaknesses"))));
            r.setRoadmapJson(mapper.writeValueAsString(asList(n.path("roadmap"))));
            return reports.save(r);
        } catch (Exception e) {
            throw new ApiException(org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR,
                "Failed to parse AI report JSON: " + e.getMessage());
        }
    }

    private static String stripCodeFences(String s) {
        if (s == null) return null;
        String t = s.trim();
        if (t.startsWith("```")) {
            int firstNewline = t.indexOf('\n');
            if (firstNewline > 0) t = t.substring(firstNewline + 1);
            if (t.endsWith("```")) t = t.substring(0, t.length() - 3);
        }
        return t.trim();
    }

    private static int clamp(int v) { return Math.max(0, Math.min(100, v)); }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }

    private static List<String> asList(JsonNode node) {
        if (node == null || !node.isArray()) return List.of();
        return java.util.stream.StreamSupport.stream(node.spliterator(), false)
            .map(n -> n.asText(""))
            .filter(s -> !s.isBlank())
            .toList();
    }

    private List<String> parseList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return mapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }
}
