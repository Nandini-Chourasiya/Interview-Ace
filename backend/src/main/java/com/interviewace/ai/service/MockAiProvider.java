package com.interviewace.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.domain.SessionMessage;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Deterministic-ish mock provider used when ANTHROPIC_API_KEY is unset.
 * Keeps the AI module fully runnable in dev without paying for tokens.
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

    public String nextQuestion(String domain, int questionNumber, List<SessionMessage> transcript) {
        List<String> pool = QUESTIONS.getOrDefault(domain, GENERIC_FALLBACK);
        int idx = (questionNumber - 1) % pool.size();
        return pool.get(idx);
    }

    /**
     * Deterministic mock report — scores tied to total transcript length so
     * longer/thoughtful answers get higher numbers. Adds small randomness
     * so reports differ between sessions.
     */
    public String generateMockReport(List<SessionMessage> transcript, String domain) {
        int totalChars = transcript.stream()
            .mapToInt(m -> m.getBody().length())
            .sum();
        int base = Math.min(95, 55 + totalChars / 60);
        int jitter = ThreadLocalRandom.current().nextInt(-4, 5);

        int overall = clamp(base + jitter);
        int technical = clamp(base + jitter + 2);
        int communication = clamp(base + jitter - 1);
        int problem = clamp(base + jitter);
        int confidence = clamp(base + jitter - 3);
        int structure = clamp(base + jitter + 1);

        try {
            return mapper.writeValueAsString(Map.of(
                "overall", overall,
                "technical", technical,
                "communication", communication,
                "problem", problem,
                "confidence", confidence,
                "structure", structure,
                "summary", "Solid attempt at the " + domain + " interview. The candidate demonstrated reasonable depth and structure across " + transcript.size() / 2 + " answered questions.",
                "strengths", List.of(
                    "Clear articulation of approach before diving into code",
                    "Considered edge cases when prompted",
                    "Comfortable with core data structures"
                ),
                "weaknesses", List.of(
                    "Could quantify trade-offs more concretely (latency, memory)",
                    "Some hand-waving on system-design boundaries",
                    "Slow to volunteer follow-up questions"
                ),
                "roadmap", List.of(
                    "Practice 5 system-design mocks emphasizing capacity estimation",
                    "Solve 3 DP problems per week for the next month",
                    "Read 'Designing Data-Intensive Applications' chapters 5-7",
                    "Record yourself answering 'tell me about a time' questions"
                )
            ));
        } catch (Exception e) {
            throw new RuntimeException("Failed to build mock report JSON", e);
        }
    }

    private int clamp(int v) {
        return Math.max(0, Math.min(100, v));
    }
}
