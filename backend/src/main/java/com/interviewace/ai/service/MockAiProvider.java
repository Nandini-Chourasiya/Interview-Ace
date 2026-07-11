package com.interviewace.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.domain.SessionMessage;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Dev-only fallback provider used when no real AI key is configured
 * (gated behind interviewace.ai.allow-mock). Questions come from small
 * per-domain pools; the report is computed ENTIRELY from the actual
 * transcript via {@link TranscriptAnalyzer} — no fixed scores or canned
 * strengths/weaknesses, so two different interviews always differ.
 */
@Service
public class MockAiProvider {

    private final ObjectMapper mapper = new ObjectMapper();

    private static final Map<String, List<String>> QUESTIONS = Map.of(
        "DSA", List.of(
            "Walk me through how you would design a function to detect a cycle in a linked list — what's the trade-off between Floyd's algorithm and a hash-set approach?",
            "Given a stream of integers, how would you maintain the median in O(log n) per insert? Talk me through your data structures.",
            "Explain how you would solve the 'k closest points to origin' problem efficiently for very large k.",
            "Describe an interesting dynamic programming problem you've solved and what tipped you off that DP was the right approach.",
            "How does QuickSelect work and when would you choose it over a full sort?"
        ),
        "System Design", List.of(
            "Design Twitter's notification system. Start with the high-level components and we'll drill into trade-offs.",
            "How would you build a rate limiter that's both fair and tolerant of bursts? Talk me through the algorithm choice.",
            "Walk me through how you'd design a global URL shortener with sub-50ms reads.",
            "If you had to design a payments ledger for an e-commerce site, what consistency model would you pick and why?",
            "How would you handle hot keys in a distributed key-value store?"
        ),
        "Frontend", List.of(
            "How does React reconciliation actually work? What does the fiber tree change about it?",
            "Walk me through the performance pitfalls in a list of 10,000 items, and how you'd virtualize it.",
            "Explain the difference between controlled and uncontrolled components — when would you pick each?",
            "What's the difference between useMemo and useCallback, and when does either actually pay off?",
            "Describe how you'd implement an undo/redo stack in a complex form."
        ),
        "Backend", List.of(
            "When would you reach for a queue over a direct synchronous call between services?",
            "Walk me through how you'd design idempotent retries for a payment processor integration.",
            "Explain the trade-offs between JWT and session-based auth in a multi-service environment.",
            "How would you structure the database for a multi-tenant SaaS where some tenants are 1000x larger than others?",
            "Describe how connection pooling works and what happens when the pool is exhausted."
        ),
        "Behavioral", List.of(
            "Tell me about a time you had to push back on a senior engineer's design choice.",
            "Walk me through a project where you owned something end-to-end. What went wrong, and what would you do differently?",
            "Describe a time you had to onboard onto a codebase you found confusing. How did you ramp up?",
            "Tell me about a disagreement with a product manager and how you resolved it.",
            "What's the most impactful thing you've shipped, and how did you measure that impact?"
        ),
        "ML", List.of(
            "Explain bias-variance trade-off with a concrete example from a project you've worked on.",
            "When would you choose a transformer over an LSTM for a sequence task?",
            "Walk me through how you'd evaluate a classification model that has very imbalanced classes.",
            "Describe how attention works in transformers — what does the math actually do?",
            "How would you debug a model that performs well on validation but poorly in production?"
        )
    );

    private static final List<String> GENERIC_FALLBACK = List.of(
        "Tell me about a recent technical challenge you solved.",
        "Walk me through your approach to debugging a tricky production issue.",
        "What's a piece of code or system you're proud of? What makes it good?",
        "Describe a trade-off you made recently and why.",
        "Where do you see yourself technically a year from now?"
    );

    public String nextQuestion(String domain, String targetRole, int questionNumber, List<SessionMessage> transcript) {
        List<String> pool = QUESTIONS.getOrDefault(poolFor(domain, targetRole), GENERIC_FALLBACK);
        int idx = (questionNumber - 1) % pool.size();
        return pool.get(idx);
    }

    /** Map the selected target role onto the closest question pool. */
    private static String poolFor(String domain, String targetRole) {
        String r = targetRole == null ? "" : targetRole.toLowerCase(Locale.ROOT);
        if (r.contains("system design")) return "System Design";
        if (r.contains("react") || r.contains("frontend") || r.contains("ui/ux")) return "Frontend";
        if (r.contains("data") || r.contains("machine learning")) return "ML";
        if (r.contains("hr") || r.contains("product") || r.contains("business")) return "Behavioral";
        if (r.contains("java") || r.contains("spring") || r.contains("backend") || r.contains("python")
            || r.contains("database") || r.contains("devops") || r.contains("cloud")) return "Backend";
        return QUESTIONS.containsKey(domain) ? domain : "";
    }

    /**
     * Transcript-driven report in the exact JSON shape the real evaluator
     * returns. Every score, strength, weakness, and per-question note is
     * derived from measured properties of THIS interview's answers.
     */
    public String generateMockReport(List<SessionMessage> transcript, String domain, String targetRole) {
        TranscriptAnalyzer.Stats stats = TranscriptAnalyzer.analyze(transcript);
        String role = targetRole == null || targetRole.isBlank() ? domain + " candidate" : targetRole;

        List<TranscriptAnalyzer.AnswerStats> answers = stats.answers();
        int answered = answers.size();
        long questionsAsked = transcript.stream()
            .filter(m -> m.getSender() == com.interviewace.ai.domain.MessageSender.AI).count();

        double avgAnswerScore = answers.stream().mapToInt(TranscriptAnalyzer::answerScore).average().orElse(20);
        int totalMarkers = answers.stream().mapToInt(TranscriptAnalyzer.AnswerStats::structureMarkers).sum();
        int totalHedges = answers.stream().mapToInt(TranscriptAnalyzer.AnswerStats::hedges).sum();
        double markersPerAnswer = answered == 0 ? 0 : (double) totalMarkers / answered;
        double hedgesPer100 = stats.totalWords() == 0 ? 0 : totalHedges * 100.0 / stats.totalWords();
        double fillersPer100 = stats.totalWords() == 0 ? 0 : stats.totalFillers() * 100.0 / stats.totalWords();

        int structure = clamp((int) Math.round(52 + markersPerAnswer * 12));
        int technical = clamp((int) Math.round(avgAnswerScore * 0.7 + stats.completenessScore() * 0.3));
        int communication = clamp((int) Math.round(stats.fluencyScore() * 0.4 + stats.grammarScore() * 0.3 + stats.professionalismScore() * 0.3));
        int problem = clamp((int) Math.round(avgAnswerScore * 0.6 + structure * 0.4));
        int confidence = clamp((int) Math.round(90 - hedgesPer100 * 8 - fillersPer100 * 3));
        int overall = clamp((int) Math.round(technical * 0.30 + communication * 0.20 + problem * 0.20 + confidence * 0.15 + structure * 0.15));

        // Best and weakest answers, by measured per-answer score.
        TranscriptAnalyzer.AnswerStats best = answers.stream()
            .max(java.util.Comparator.comparingInt(TranscriptAnalyzer::answerScore)).orElse(null);
        TranscriptAnalyzer.AnswerStats worst = answers.stream()
            .min(java.util.Comparator.comparingInt(TranscriptAnalyzer::answerScore)).orElse(null);

        String summary = String.format(Locale.ROOT,
            "You answered %d of %d questions in this %s interview for the %s role. " +
            "Your answers averaged %.0f words%s, with %d filler word%s across the session. %s%s",
            answered, questionsAsked, domain, role,
            stats.avgAnswerWords(),
            stats.wordsPerMinute() > 0 ? String.format(Locale.ROOT, " at roughly %.0f words/minute", stats.wordsPerMinute()) : "",
            stats.totalFillers(), stats.totalFillers() == 1 ? "" : "s",
            best != null ? String.format(Locale.ROOT, "Your strongest response was Q%d (%d words, %d reasoning connectors). ", best.question(), best.words(), best.structureMarkers()) : "",
            worst != null && worst != best ? String.format(Locale.ROOT, "Q%d was the thinnest at %d words — that's the first one to redo.", worst.question(), worst.words()) : "");

        // Strengths/weaknesses selected by what the transcript actually shows.
        List<String> strengths = new ArrayList<>();
        if (stats.avgAnswerWords() >= 50) strengths.add(String.format(Locale.ROOT, "Substantial answers — you averaged %.0f words per response, enough to show real reasoning.", stats.avgAnswerWords()));
        if (markersPerAnswer >= 2) strengths.add(String.format(Locale.ROOT, "Organized thinking — you used %d sequencing/causal connectors (\"first\", \"because\", \"trade-off\") across your answers.", totalMarkers));
        if (fillersPer100 < 1.5) strengths.add(String.format(Locale.ROOT, "Clean delivery — only %d filler word%s in %d words of answers.", stats.totalFillers(), stats.totalFillers() == 1 ? "" : "s", stats.totalWords()));
        if (stats.professionalismScore() >= 85) strengths.add("Professional tone throughout — no slang or casual fillers crept into your answers.");
        if (stats.wordsPerMinute() >= 90 && stats.wordsPerMinute() <= 160) strengths.add(String.format(Locale.ROOT, "Comfortable pacing around %.0f words/minute — easy to follow without dragging.", stats.wordsPerMinute()));
        if (best != null && strengths.size() < 3) strengths.add(String.format(Locale.ROOT, "Q%d shows what you're capable of: %d words with structured reasoning — bring that energy to every answer.", best.question(), best.words()));
        if (answered >= questionsAsked && questionsAsked > 0 && strengths.size() < 3) strengths.add("You completed every question asked — no bail-outs under pressure.");

        List<String> weaknesses = new ArrayList<>();
        if (stats.avgAnswerWords() < 25) weaknesses.add(String.format(Locale.ROOT, "Answers are too thin — %.0f words on average. Interviewers can't score reasoning they never hear.", stats.avgAnswerWords()));
        if (fillersPer100 >= 3) weaknesses.add(String.format(Locale.ROOT, "Filler density is high — %d fillers in %d words (%.1f per 100). Pause silently instead of saying \"um\" or \"like\".", stats.totalFillers(), stats.totalWords(), fillersPer100));
        if (hedgesPer100 >= 2) weaknesses.add(String.format(Locale.ROOT, "Hedging undermines your answers — phrases like \"I think\" and \"maybe\" appeared %d times. State your position, then qualify it.", totalHedges));
        if (markersPerAnswer < 1) weaknesses.add("Answers lack visible structure — almost no \"first / then / because\" connectors. Lead with a one-line plan before diving in.");
        if (answered < questionsAsked) weaknesses.add(String.format(Locale.ROOT, "%d question%s went unanswered — in a real loop that's an automatic flag.", questionsAsked - answered, questionsAsked - answered == 1 ? "" : "s"));
        if (worst != null && weaknesses.size() < 2) weaknesses.add(String.format(Locale.ROOT, "Q%d got only %d words — treat every question as worth a full answer, even late in the session.", worst.question(), worst.words()));

        // Roadmap keyed to the two weakest axes, phrased for the target role.
        Map<String, Integer> axes = new LinkedHashMap<>();
        axes.put("technical", technical);
        axes.put("communication", communication);
        axes.put("problem", problem);
        axes.put("confidence", confidence);
        axes.put("structure", structure);
        List<String> weakestAxes = axes.entrySet().stream()
            .sorted(Map.Entry.comparingByValue())
            .limit(2).map(Map.Entry::getKey).toList();
        List<String> roadmap = new ArrayList<>();
        for (String axis : weakestAxes) {
            switch (axis) {
                case "technical" -> roadmap.add(String.format("Drill core %s topics daily — 30 minutes of focused questions in your weakest area from this session.", role));
                case "communication" -> roadmap.add("Record yourself answering two questions aloud and count fillers per answer — aim to halve them within two weeks.");
                case "problem" -> roadmap.add("Practice the 'restate → plan → solve → verify' loop on one problem per day so your reasoning is visible, not just the result.");
                case "confidence" -> roadmap.add("Replace hedges with commitments: answer first, qualify after. Rehearse openings like 'My approach would be…' until they're automatic.");
                case "structure" -> roadmap.add("Start every answer with a one-line roadmap ('Three parts: X, Y, Z') — it forces structure and buys thinking time.");
            }
        }
        roadmap.add(String.format("Retake this %s interview in a week and compare reports — your scores are measured from your answers, so improvement will show.", role));

        // Per-question evaluations from the measured stats.
        List<Map<String, Object>> questionEvals = new ArrayList<>();
        for (TranscriptAnalyzer.AnswerStats a : answers) {
            int score = TranscriptAnalyzer.answerScore(a);
            String evaluation = String.format(Locale.ROOT,
                "Measured from your answer: %d words, %d filler word%s, %d reasoning connector%s%s. %s",
                a.words(), a.fillers(), a.fillers() == 1 ? "" : "s",
                a.structureMarkers(), a.structureMarkers() == 1 ? "" : "s",
                a.hedges() > 0 ? String.format(Locale.ROOT, ", %d hedge%s", a.hedges(), a.hedges() == 1 ? "" : "s") : "",
                a.words() < 25 ? "Too brief to demonstrate depth — expand with the why, not just the what."
                    : a.structureMarkers() >= 2 ? "Substantive and visibly structured."
                    : "Reasonable substance, but the reasoning chain isn't spelled out.");
            String ideal = String.format(
                "A strong answer states the approach up front, walks through the reasoning step by step, names concrete tools or trade-offs a %s would know, and closes with the outcome.",
                role);
            questionEvals.add(Map.of(
                "n", a.question(), "score", score, "evaluation", evaluation, "ideal", ideal));
        }

        try {
            Map<String, Object> report = new LinkedHashMap<>();
            report.put("overall", overall);
            report.put("technical", technical);
            report.put("communication", communication);
            report.put("problem", problem);
            report.put("confidence", confidence);
            report.put("structure", structure);
            report.put("fluency", stats.fluencyScore());
            report.put("professionalism", stats.professionalismScore());
            report.put("grammar", stats.grammarScore());
            report.put("speakingSpeed", stats.paceScore());
            report.put("summary", summary);
            report.put("strengths", strengths);
            report.put("weaknesses", weaknesses);
            report.put("roadmap", roadmap);
            report.put("questions", questionEvals);
            return mapper.writeValueAsString(report);
        } catch (Exception e) {
            throw new RuntimeException("Failed to build mock report JSON", e);
        }
    }

    private int clamp(int v) {
        return Math.max(0, Math.min(100, v));
    }
}
