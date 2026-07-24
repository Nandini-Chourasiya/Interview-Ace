package com.interviewace.ai.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.AiReportRepository;
import com.interviewace.ai.SessionMessageRepository;
import com.interviewace.ai.config.AiProperties;
import com.interviewace.ai.domain.AiReport;
import com.interviewace.ai.domain.MessageSender;
import com.interviewace.ai.domain.MockSession;
import com.interviewace.ai.domain.SessionMessage;
import com.interviewace.ai.dto.AiReportResponse;
import com.interviewace.ai.dto.QuestionEvalDto;
import com.interviewace.common.ApiException;
import com.interviewace.xp.service.XpService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class AiReportService {

    private static final Logger log = LoggerFactory.getLogger(AiReportService.class);
    private final ObjectMapper mapper = new ObjectMapper();

    /** Flat XP for finishing an AI interview to its natural end. The interview score
     *  drives the report/analytics only — it no longer affects XP. */
    private static final int AI_COMPLETION_XP = 30;
    /** AI sessions are sized at ~5 minutes per question (see AiInterviewerService.start). */
    private static final int AI_MINUTES_PER_QUESTION = 5;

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
        var promptMessages = AiPrompts.buildMessagesForReport(
            transcript, session.getDomain(), session.getTargetLevel(), session.getDifficulty());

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
            json = mockProvider.generateMockReport(transcript, session.getDomain(), session.getTargetLevel());
        }

        AiReport saved = persistReport(session.getId(), json, transcript);

        // XP is flat for genuinely completing the interview — the score is used
        // for the report/analytics only, never for XP. Award only when the
        // interview reached its natural end: every scheduled question asked AND
        // answered. Ending early (fewer questions asked, or a trailing
        // unanswered question) earns nothing, which removes the
        // "answer one, bail, collect XP" farm.
        long aiQuestions = transcript.stream().filter(m -> m.getSender() == MessageSender.AI).count();
        long userAnswers = transcript.stream().filter(m -> m.getSender() == MessageSender.USER).count();
        int expectedQuestions = (session.getDurationMin() != null && session.getDurationMin() > 0)
            ? session.getDurationMin() / AI_MINUTES_PER_QUESTION : 0;
        boolean completedNormally = aiQuestions > 0 && userAnswers >= aiQuestions
            && (expectedQuestions == 0 || aiQuestions >= expectedQuestions);
        if (completedNormally) {
            xp.awardXp(session.getDeveloper().getId(), AI_COMPLETION_XP, "ai-interview:" + session.getDomain());
        }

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
            parseQuestions(r.getQuestionsJson()),
            parseMetrics(r.getMetricsJson()),
            r.getGeneratedAt()
        );
    }

    /* ─────────────────────── helpers ─────────────────────── */

    private AiReport persistReport(Long sessionId, String json, List<SessionMessage> transcript) {
        // Deterministic analytics measured from the actual transcript — always
        // computed so every report carries real speech/text metrics, and used
        // as the fallback when the evaluator omits an axis.
        TranscriptAnalyzer.Stats stats = TranscriptAnalyzer.analyze(transcript);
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
            r.setQuestionsJson(mapper.writeValueAsString(buildQuestionEvals(n.path("questions"), transcript, stats)));
            r.setMetricsJson(mapper.writeValueAsString(buildMetrics(n, stats)));
            // Flush so @CreationTimestamp populates generatedAt before we serialize the response.
            return reports.saveAndFlush(r);
        } catch (Exception e) {
            throw new ApiException(org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR,
                "Failed to parse AI report JSON: " + e.getMessage());
        }
    }

    /**
     * Extended analytics: qualitative axes from the evaluator (fluency,
     * professionalism, grammar, speaking speed) with measured fallbacks, plus
     * hard measurements (words/minute, filler-word count, answer length) that
     * come from the transcript regardless of provider.
     */
    private Map<String, Object> buildMetrics(JsonNode n, TranscriptAnalyzer.Stats stats) {
        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("fluency", clamp(n.path("fluency").asInt(stats.fluencyScore())));
        metrics.put("professionalism", clamp(n.path("professionalism").asInt(stats.professionalismScore())));
        metrics.put("grammar", clamp(n.path("grammar").asInt(stats.grammarScore())));
        metrics.put("speakingSpeed", clamp(n.path("speakingSpeed").asInt(stats.paceScore())));
        metrics.put("answerCompleteness", stats.completenessScore());
        if (stats.wordsPerMinute() > 0) metrics.put("wordsPerMinute", stats.wordsPerMinute());
        metrics.put("fillerWords", stats.totalFillers());
        metrics.put("avgAnswerWords", stats.avgAnswerWords());
        metrics.put("answersAnalyzed", stats.answers().size());
        return metrics;
    }

    /**
     * Zips the interviewer questions and candidate answers out of the real
     * transcript with the evaluator's per-question judgments (matched by
     * question number). Question and answer text always come from the
     * transcript itself, never from the model, so they can't be hallucinated.
     */
    private List<QuestionEvalDto> buildQuestionEvals(JsonNode aiQuestions,
                                                     List<SessionMessage> transcript,
                                                     TranscriptAnalyzer.Stats stats) {
        // Pair the transcript into (question, answer) in interview order.
        List<String[]> pairs = new ArrayList<>();
        String question = null;
        StringBuilder answer = null;
        for (SessionMessage m : transcript) {
            if (m.getSender() == MessageSender.AI) {
                if (question != null) pairs.add(new String[]{question, answer == null ? "" : answer.toString()});
                question = m.getBody();
                answer = null;
            } else if (m.getSender() == MessageSender.USER && question != null) {
                if (answer == null) answer = new StringBuilder(m.getBody());
                else answer.append("\n").append(m.getBody());
            }
        }
        if (question != null) pairs.add(new String[]{question, answer == null ? "" : answer.toString()});

        Map<Integer, JsonNode> evalByN = new HashMap<>();
        if (aiQuestions != null && aiQuestions.isArray()) {
            for (JsonNode e : aiQuestions) evalByN.put(e.path("n").asInt(-1), e);
        }
        Map<Integer, TranscriptAnalyzer.AnswerStats> statsByN = new HashMap<>();
        for (TranscriptAnalyzer.AnswerStats a : stats.answers()) statsByN.putIfAbsent(a.question(), a);

        List<QuestionEvalDto> out = new ArrayList<>();
        for (int i = 0; i < pairs.size(); i++) {
            int qn = i + 1;
            JsonNode e = evalByN.get(qn);
            TranscriptAnalyzer.AnswerStats as = statsByN.get(qn);
            Integer score = null;
            String evaluation = "";
            String ideal = "";
            if (e != null) {
                score = clamp(e.path("score").asInt(as != null ? TranscriptAnalyzer.answerScore(as) : 0));
                evaluation = truncate(e.path("evaluation").asText(""), 2000);
                ideal = truncate(e.path("ideal").asText(""), 2000);
            } else if (as != null) {
                score = TranscriptAnalyzer.answerScore(as);
            }
            out.add(new QuestionEvalDto(qn, pairs.get(i)[0], pairs.get(i)[1], score, evaluation, ideal));
        }
        return out;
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

    private List<QuestionEvalDto> parseQuestions(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return mapper.readValue(json, new TypeReference<List<QuestionEvalDto>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private Map<String, Object> parseMetrics(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return mapper.readValue(json, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }
}
