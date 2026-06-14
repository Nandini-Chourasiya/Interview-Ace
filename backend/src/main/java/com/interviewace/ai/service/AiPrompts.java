package com.interviewace.ai.service;

import com.interviewace.ai.domain.SessionMessage;

import java.util.List;
import java.util.Map;

/**
 * Centralized prompt builders for Claude. Kept simple — the AI service
 * stitches the strings together and ships them off.
 */
public final class AiPrompts {

    private AiPrompts() {}

    /** Stable system prefix — eligible for Anthropic prompt caching. */
    public static String systemPrompt(String domain, String targetLevel, String difficulty) {
        String level = targetLevel == null ? "mid" : targetLevel;
        String diff = difficulty == null ? "MEDIUM" : difficulty;
        return """
            You are an experienced technical interviewer for the %s domain.
            You are conducting a mock interview for a candidate targeting a %s role at %s difficulty.

            Your behaviour:
            - Ask exactly ONE focused question at a time.
            - Build natural follow-ups on the candidate's previous answer when relevant.
            - NEVER repeat or rephrase a question you have already asked earlier in this conversation;
              every question must explore new ground or dig deeper into the candidate's last answer.
            - Use the conversation so far as context — adapt difficulty and topic to how the candidate
              has been answering.
            - Mix conceptual and practical questions; for technical domains include a coding/design problem.
            - Keep each question concise (1-3 sentences).
            - Do not include preamble, numbering, or commentary. Output ONLY the question text.
            - If the candidate's previous answer was clearly wrong or shallow, gently steer them — never insult.
            """.formatted(domain, level, diff);
    }

    /** Builds a Claude messages list from the transcript so far, ending with a "next question" cue. */
    public static List<Map<String, String>> buildMessagesForNextQuestion(
            List<SessionMessage> transcript, int questionNumber, int totalQuestions) {

        var messages = new java.util.ArrayList<Map<String, String>>();
        for (SessionMessage m : transcript) {
            String role = switch (m.getSender()) {
                case AI -> "assistant";
                case USER -> "user";
                case SYSTEM -> "user"; // collapse system into user for Claude
            };
            messages.add(Map.of("role", role, "content", m.getBody()));
        }
        // Final user-turn cue
        messages.add(Map.of(
            "role", "user",
            "content", "Please ask question " + questionNumber + " of " + totalQuestions + "."
        ));
        return messages;
    }

    /** Report-generation system prompt. Returns strict JSON only. */
    public static String reportSystemPrompt() {
        return """
            You are an expert interview evaluator. Given a full interview transcript,
            you score the candidate on six axes (0-100) and produce a short narrative.

            Output ONLY a single JSON object with these exact keys:
            {
              "overall": int,
              "technical": int,
              "communication": int,
              "problem": int,
              "confidence": int,
              "structure": int,
              "summary": string,
              "strengths": [string, ...],
              "weaknesses": [string, ...],
              "roadmap": [string, ...]
            }

            Scoring rubric:
            - 90-100: Senior-level mastery.
            - 75-89: Solid, hireable mid/senior.
            - 60-74: Needs improvement, possibly junior fit.
            - Below 60: Significant gaps.

            Be specific and constructive in strengths/weaknesses/roadmap. 3-6 items each.
            Do not include markdown, code fences, or any text outside the JSON object.
            """;
    }

    public static List<Map<String, String>> buildMessagesForReport(List<SessionMessage> transcript,
                                                                   String domain, String targetLevel) {
        StringBuilder sb = new StringBuilder();
        sb.append("Domain: ").append(domain).append("\n");
        sb.append("Target level: ").append(targetLevel == null ? "mid" : targetLevel).append("\n\n");
        sb.append("Transcript:\n");
        for (SessionMessage m : transcript) {
            sb.append("[").append(m.getSender().name()).append("] ").append(m.getBody()).append("\n\n");
        }
        sb.append("\nScore this candidate now. Output JSON only.");
        return List.of(Map.of("role", "user", "content", sb.toString()));
    }
}
