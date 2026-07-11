package com.interviewace.ai.service;

import com.interviewace.ai.domain.MessageSender;
import com.interviewace.ai.domain.SessionMessage;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic, transcript-driven speech/text analytics.
 *
 * Every number here is measured from what the candidate actually typed or
 * said (word counts, filler words, pacing between messages, structure
 * markers…) so two different interviews can never produce the same figures.
 * Used for the measured metrics attached to every report, as the fallback
 * when the AI evaluator omits a score, and to drive the dev-only mock report.
 */
public final class TranscriptAnalyzer {

    private TranscriptAnalyzer() {}

    private static final Pattern FILLERS = Pattern.compile(
        "\\b(um+|uh+|erm+|hmm+|you know|i mean|basically|literally|actually|kind of|kinda|sort of|sorta|like)\\b",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern HEDGES = Pattern.compile(
        "\\b(i think|i guess|i believe|maybe|probably|perhaps|not sure|i suppose|i feel like)\\b",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern STRUCTURE_MARKERS = Pattern.compile(
        "\\b(first|firstly|second|secondly|third|then|next|finally|because|therefore|however|for example|for instance|trade-?offs?|in terms of|on the other hand|so that|as a result|compared to)\\b",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern CASUAL = Pattern.compile(
        "\\b(gonna|wanna|gotta|dunno|yeah|nah|bro|dude|lol|idk|btw)\\b",
        Pattern.CASE_INSENSITIVE);

    /** Measured stats for one candidate answer. */
    public record AnswerStats(
        int question,          // 1-based interviewer-question number this answers
        int words,
        int sentences,
        int fillers,
        int hedges,
        int structureMarkers,
        int casualWords,
        double wordsPerMinute  // 0 when timing is unusable
    ) {}

    /** Aggregated stats for the whole interview. */
    public record Stats(
        List<AnswerStats> answers,
        int totalWords,
        int totalFillers,
        double avgAnswerWords,
        double wordsPerMinute,   // average across answers with usable timing
        int fluencyScore,
        int paceScore,
        int professionalismScore,
        int grammarScore,
        int completenessScore
    ) {
        public boolean isEmpty() { return answers.isEmpty(); }
    }

    public static Stats analyze(List<SessionMessage> transcript) {
        List<AnswerStats> answers = new ArrayList<>();
        int questionNumber = 0;
        Instant previousAt = null;

        for (SessionMessage m : transcript) {
            if (m.getSender() == MessageSender.AI) {
                questionNumber++;
                previousAt = m.getCreatedAt();
                continue;
            }
            if (m.getSender() != MessageSender.USER) continue;

            String body = m.getBody() == null ? "" : m.getBody().trim();
            int words = countWords(body);
            int sentences = Math.max(1, countMatches(Pattern.compile("[.!?]+"), body));
            int fillers = countMatches(FILLERS, body);
            int hedges = countMatches(HEDGES, body);
            int markers = countMatches(STRUCTURE_MARKERS, body);
            int casual = countMatches(CASUAL, body);

            double wpm = 0;
            if (previousAt != null && m.getCreatedAt() != null) {
                long seconds = Duration.between(previousAt, m.getCreatedAt()).getSeconds();
                if (seconds >= 5 && seconds <= 30 * 60) {
                    wpm = words / (seconds / 60.0);
                }
            }
            previousAt = m.getCreatedAt();

            answers.add(new AnswerStats(Math.max(1, questionNumber), words, sentences, fillers, hedges, markers, casual, wpm));
        }

        if (answers.isEmpty()) {
            return new Stats(answers, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        }

        int totalWords = answers.stream().mapToInt(AnswerStats::words).sum();
        int totalFillers = answers.stream().mapToInt(AnswerStats::fillers).sum();
        double avgWords = (double) totalWords / answers.size();
        double avgWpm = answers.stream().filter(a -> a.wordsPerMinute() > 0)
            .mapToDouble(AnswerStats::wordsPerMinute).average().orElse(0);

        return new Stats(
            answers, totalWords, totalFillers, round1(avgWords), round1(avgWpm),
            fluencyScore(totalWords, totalFillers),
            paceScore(avgWpm),
            professionalismScore(answers, totalWords),
            grammarScore(answers),
            completenessScore(avgWords)
        );
    }

    /** Heuristic 0-100 score for a single answer — used when no AI evaluation exists. */
    public static int answerScore(AnswerStats a) {
        int score = 35;
        // Substance: 40-120+ words is a solid spoken/typed interview answer.
        score += Math.min(35, (int) (a.words() / 3.5));
        // Organized reasoning ("first… because… trade-off…") reads as signal.
        score += Math.min(15, a.structureMarkers() * 3);
        // Fillers and hedging pull an answer down.
        score -= Math.min(15, a.fillers() * 2);
        score -= Math.min(10, a.hedges() * 2);
        if (a.words() < 8) score = Math.min(score, 30); // "yes"/"I don't know" answers
        return clamp(score);
    }

    /* ─────────────── axis scores ─────────────── */

    private static int fluencyScore(int totalWords, int totalFillers) {
        if (totalWords == 0) return 0;
        double per100 = totalFillers * 100.0 / totalWords;
        return clamp((int) Math.round(96 - per100 * 9));
    }

    private static int paceScore(double wpm) {
        if (wpm <= 0) return 70;          // no usable timing — neutral
        if (wpm < 40) return 68;          // typed answers land here; don't punish
        if (wpm < 90) return 78;          // measured, slightly slow
        if (wpm <= 160) return 92;        // conversational sweet spot
        if (wpm <= 200) return 80;        // fast
        return 65;                        // rushed
    }

    private static int professionalismScore(List<AnswerStats> answers, int totalWords) {
        if (totalWords == 0) return 0;
        int casual = answers.stream().mapToInt(AnswerStats::casualWords).sum();
        double per100 = casual * 100.0 / totalWords;
        return clamp((int) Math.round(92 - per100 * 10));
    }

    private static int grammarScore(List<AnswerStats> answers) {
        int score = 88;
        for (AnswerStats a : answers) {
            double wordsPerSentence = (double) a.words() / a.sentences();
            if (a.words() > 30 && a.sentences() <= 1) score -= 4;   // long unpunctuated run
            else if (wordsPerSentence > 40) score -= 2;             // run-on sentences
        }
        return clamp(score);
    }

    private static int completenessScore(double avgWords) {
        if (avgWords >= 80) return 92;
        if (avgWords >= 50) return 82;
        if (avgWords >= 25) return 68;
        if (avgWords >= 10) return 52;
        return 32;
    }

    /* ─────────────── helpers ─────────────── */

    private static int countWords(String s) {
        if (s.isBlank()) return 0;
        return s.trim().split("\\s+").length;
    }

    private static int countMatches(Pattern p, String s) {
        Matcher m = p.matcher(s.toLowerCase(Locale.ROOT));
        int n = 0;
        while (m.find()) n++;
        return n;
    }

    private static int clamp(int v) { return Math.max(0, Math.min(100, v)); }

    private static double round1(double v) { return Math.round(v * 10.0) / 10.0; }
}
