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
            You are conducting a mock interview for a candidate targeting a "%s" role at %s difficulty.

            Your behaviour:
            - Draw questions from the core skills, tools, and day-to-day responsibilities
              of the target role — a Java Developer gets Java/JVM questions, a Data Analyst
              gets SQL/statistics/visualization questions, an HR Interview covers
              behavioral and situational questions, and so on.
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

    /**
     * Builds the "next question" prompt as a SINGLE user-role message that embeds
     * the conversation so far. This keeps full context (so follow-ups adapt to the
     * candidate's answers) while satisfying Gemini's requirement that the contents
     * array starts with a `user` turn and alternates — a transcript that opens with
     * the AI's first question (role `model`) would otherwise be rejected (400) and
     * silently fall back to the mock provider. Anthropic accepts this shape too.
     */
    public static List<Map<String, String>> buildMessagesForNextQuestion(
            List<SessionMessage> transcript, int questionNumber, int totalQuestions) {

        StringBuilder sb = new StringBuilder();
        if (transcript.isEmpty()) {
            sb.append("Begin the interview. Ask question 1 of ").append(totalQuestions)
              .append(". Output ONLY the question.");
        } else {
            sb.append("Interview so far:\n\n");
            for (SessionMessage m : transcript) {
                String who = switch (m.getSender()) {
                    case AI -> "Interviewer";
                    case USER -> "Candidate";
                    case SYSTEM -> "System";
                };
                sb.append(who).append(": ").append(m.getBody()).append("\n\n");
            }
            sb.append("Based on the candidate's answers above, ask question ")
              .append(questionNumber).append(" of ").append(totalQuestions)
              .append(". It must be a context-aware follow-up that builds on what they said, ")
              .append("must NOT repeat or rephrase any earlier question, and should adapt the ")
              .append("difficulty to how well they have been answering. Output ONLY the question.");
        }
        return List.of(Map.of("role", "user", "content", sb.toString()));
    }

    /** Report-generation system prompt. Returns strict JSON only. */
    public static String reportSystemPrompt() {
        return """
            You are an expert interview evaluator. Given a full interview transcript,
            you evaluate the candidate STRICTLY for the target role they are
            interviewing for, using ONLY what they actually said in this transcript.
            Never invent details the candidate did not say.

            Output ONLY a single JSON object with these exact keys:
            {
              "overall": int,
              "technical": int,
              "communication": int,
              "problem": int,
              "confidence": int,
              "structure": int,
              "fluency": int,
              "professionalism": int,
              "grammar": int,
              "speakingSpeed": int,
              "summary": string,
              "strengths": [string, ...],
              "weaknesses": [string, ...],
              "roadmap": [string, ...],
              "questions": [
                { "n": int, "score": int, "evaluation": string, "ideal": string }, ...
              ]
            }

            All scores are 0-100 integers.
            - "technical" measures knowledge required by the TARGET ROLE specifically.
            - "fluency" measures flow of language; filler words and rambling lower it.
            - "professionalism" measures tone and vocabulary.
            - "grammar" measures grammar and sentence construction in the answers.
            - "speakingSpeed" measures pacing quality (rushed or dragging answers lower it).
            - "summary" is 3-6 sentences citing concrete moments from THIS interview.
            - "strengths"/"weaknesses": 3-6 items each, each grounded in something the
              candidate actually said (quote or paraphrase it).
            - "roadmap": 3-6 prioritized, role-specific study actions.
            - "questions": exactly one entry per interviewer question, in order,
              with "n" starting at 1 matching the Q numbers in the transcript.
              "score" rates THAT answer alone; "evaluation" is 1-3 sentences on what
              the answer got right or wrong; "ideal" is 1-3 sentences describing what
              a strong answer would include.

            Scoring rubric:
            - 90-100: Senior-level mastery.
            - 75-89: Solid, hireable mid/senior.
            - 60-74: Needs improvement, possibly junior fit.
            - Below 60: Significant gaps.
            - Empty, evasive, or off-topic answers must score below 40.

            Every number must be earned by the transcript — different interviews must
            produce different reports. Do not include markdown, code fences, or any
            text outside the JSON object.
            """;
    }

    public static List<Map<String, String>> buildMessagesForReport(List<SessionMessage> transcript,
                                                                   String domain, String targetLevel,
                                                                   String difficulty) {
        StringBuilder sb = new StringBuilder();
        sb.append("Domain: ").append(domain).append("\n");
        sb.append("Target role: ").append(targetLevel == null ? "mid-level engineer" : targetLevel).append("\n");
        sb.append("Difficulty: ").append(difficulty == null ? "MEDIUM" : difficulty).append("\n\n");
        sb.append("Transcript (Q = interviewer question, A = candidate answer):\n\n");
        int q = 0;
        for (SessionMessage m : transcript) {
            switch (m.getSender()) {
                case AI -> {
                    q++;
                    sb.append("Q").append(q).append(": ").append(m.getBody()).append("\n\n");
                }
                case USER -> sb.append("A").append(Math.max(1, q)).append(": ").append(m.getBody()).append("\n\n");
                case SYSTEM -> sb.append("[System]: ").append(m.getBody()).append("\n\n");
            }
        }
        sb.append("\nEvaluate this candidate for the target role now. Output JSON only.");
        return List.of(Map.of("role", "user", "content", sb.toString()));
    }
}
