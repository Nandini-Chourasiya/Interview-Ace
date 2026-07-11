package com.interviewace.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.domain.MessageSender;
import com.interviewace.ai.domain.SessionMessage;
import com.interviewace.ai.service.MockAiProvider;
import com.interviewace.ai.service.TranscriptAnalyzer;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The report fallback must be computed from the actual transcript — two
 * different interviews may never produce identical reports, and every
 * evaluator-JSON key the persistence layer expects must be present.
 */
class TranscriptDrivenReportTest {

    private final MockAiProvider provider = new MockAiProvider();
    private final ObjectMapper mapper = new ObjectMapper();

    private static List<SessionMessage> strongTranscript() {
        return List.of(
            new SessionMessage(1L, MessageSender.AI, "Explain database indexing."),
            new SessionMessage(1L, MessageSender.USER,
                "First, an index is a sorted structure — usually a B-tree — that lets the database "
                + "find rows in O(log n) instead of scanning. Second, the trade-off is slower writes "
                + "because every insert must update the tree. Therefore I index selectively: columns in "
                + "WHERE clauses and join keys, and I check query plans before and after to verify impact."),
            new SessionMessage(1L, MessageSender.AI, "How would you design idempotent retries?"),
            new SessionMessage(1L, MessageSender.USER,
                "I would attach an idempotency key to each request, store it with the result, and return "
                + "the stored result on replay. Because retries can race, the key check and the write must "
                + "happen in one transaction, for example with an insert-if-absent on a unique constraint.")
        );
    }

    private static List<SessionMessage> weakTranscript() {
        return List.of(
            new SessionMessage(2L, MessageSender.AI, "Explain database indexing."),
            new SessionMessage(2L, MessageSender.USER, "Um, like, I think it makes stuff faster maybe."),
            new SessionMessage(2L, MessageSender.AI, "How would you design idempotent retries?"),
            new SessionMessage(2L, MessageSender.USER, "not sure, uh, retry I guess")
        );
    }

    @Test
    void reportsDifferWithTranscriptQuality() throws Exception {
        JsonNode strong = mapper.readTree(provider.generateMockReport(strongTranscript(), "Backend", "Java Developer"));
        JsonNode weak = mapper.readTree(provider.generateMockReport(weakTranscript(), "Backend", "Java Developer"));

        assertThat(strong.path("overall").asInt()).isGreaterThan(weak.path("overall").asInt());
        assertThat(strong.path("technical").asInt()).isGreaterThan(weak.path("technical").asInt());
        assertThat(strong.path("fluency").asInt()).isGreaterThan(weak.path("fluency").asInt());
        assertThat(strong.path("summary").asText()).isNotEqualTo(weak.path("summary").asText());
    }

    @Test
    void reportCarriesEveryExpectedKeyAndPerQuestionEvaluations() throws Exception {
        JsonNode n = mapper.readTree(provider.generateMockReport(strongTranscript(), "Backend", "Java Developer"));

        for (String key : new String[]{"overall", "technical", "communication", "problem", "confidence",
                "structure", "fluency", "professionalism", "grammar", "speakingSpeed"}) {
            assertThat(n.path(key).isInt()).as(key).isTrue();
            assertThat(n.path(key).asInt()).isBetween(0, 100);
        }
        assertThat(n.path("summary").asText()).contains("2 of 2");
        assertThat(n.path("strengths").size()).isGreaterThanOrEqualTo(2);
        assertThat(n.path("weaknesses").size()).isGreaterThanOrEqualTo(1);
        assertThat(n.path("roadmap").size()).isGreaterThanOrEqualTo(2);

        JsonNode questions = n.path("questions");
        assertThat(questions.isArray()).isTrue();
        assertThat(questions.size()).isEqualTo(2);
        assertThat(questions.get(0).path("n").asInt()).isEqualTo(1);
        assertThat(questions.get(0).path("score").asInt()).isBetween(0, 100);
        assertThat(questions.get(0).path("evaluation").asText()).isNotBlank();
    }

    @Test
    void analyzerMeasuresFillersAndStructure() {
        TranscriptAnalyzer.Stats weak = TranscriptAnalyzer.analyze(weakTranscript());
        TranscriptAnalyzer.Stats strong = TranscriptAnalyzer.analyze(strongTranscript());

        assertThat(weak.totalFillers()).isGreaterThan(0);
        assertThat(strong.answers().get(0).structureMarkers()).isGreaterThanOrEqualTo(3);
        assertThat(strong.fluencyScore()).isGreaterThan(weak.fluencyScore());
        assertThat(strong.completenessScore()).isGreaterThan(weak.completenessScore());
    }
}
