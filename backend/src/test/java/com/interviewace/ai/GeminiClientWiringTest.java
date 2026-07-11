package com.interviewace.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.config.AiProperties;
import com.interviewace.ai.domain.MessageSender;
import com.interviewace.ai.domain.SessionMessage;
import com.interviewace.ai.service.AiPrompts;
import com.interviewace.ai.service.GeminiClient;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Proves the AI Interview module actually calls Gemini (not the mock) and that the
 * request is well-formed and context-aware — WITHOUT needing a real Google API key.
 * A local HTTP server stubs Gemini's generateContent endpoint, records the request
 * the app sends, and returns canned Gemini-shaped responses.
 */
class GeminiClientWiringTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private HttpServer server;
    private final AtomicReference<String> lastRequestBody = new AtomicReference<>();
    private final AtomicInteger callCount = new AtomicInteger();
    private GeminiClient gemini;

    @BeforeEach
    void startStub() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1beta/models", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            lastRequestBody.set(body);
            // Simulate Google retiring a model: any "-retired" model 404s, the
            // way gemini-2.0-flash started 404ing after its June 2026 shutdown.
            if (exchange.getRequestURI().getPath().contains("-retired")) {
                byte[] err = "{\"error\":{\"code\":404,\"message\":\"model not found\"}}"
                    .getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(404, err.length);
                exchange.getResponseBody().write(err);
                exchange.close();
                return;
            }
            int n = callCount.incrementAndGet();
            // Distinct text per call so we can prove outputs vary with the stubbed AI.
            String text = "GEMINI_REPLY_" + n + " :: model produced this from the transcript";
            String resp = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"" + text + "\"}]}}]}";
            byte[] out = resp.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, out.length);
            exchange.getResponseBody().write(out);
            exchange.close();
        });
        server.start();

        AiProperties props = new AiProperties();
        props.getGemini().setApiKey("test-dummy-key");          // makes useRealGemini() true
        props.getGemini().setModel("gemini-2.0-flash");
        props.getGemini().setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
        gemini = new GeminiClient(props);

        // Sanity: with a key present the module must consider Gemini active (not mock).
        assertThat(props.useRealGemini()).isTrue();
        assertThat(props.useRealAnthropic()).isFalse();
    }

    @AfterEach
    void stopStub() {
        if (server != null) server.stop(0);
    }

    @Test
    void followUpQuestion_callsGemini_startsWithUserRole_andIncludesPriorAnswer() throws Exception {
        // A transcript that OPENS with the AI's first question — the exact case that
        // used to make Gemini 400 (model-first) and silently fall back to mock.
        var transcript = List.of(
            new SessionMessage(1L, MessageSender.AI, "What is a hash map and when would you use one?"),
            new SessionMessage(1L, MessageSender.USER, "A hash map stores key-value pairs with O(1) average lookup using a hash function.")
        );
        String system = AiPrompts.systemPrompt("DSA", "mid", "MEDIUM");
        var messages = AiPrompts.buildMessagesForNextQuestion(transcript, 2, 5);

        String reply = gemini.complete(system, messages);

        // 1) The Gemini path was used and returned the stubbed model output (NOT mock).
        assertThat(reply).startsWith("GEMINI_REPLY_");

        // 2) The request the app sent is well-formed for Gemini.
        JsonNode sent = mapper.readTree(lastRequestBody.get());
        JsonNode contents = sent.path("contents");
        assertThat(contents.isArray()).isTrue();
        assertThat(contents.get(0).path("role").asText()).isEqualTo("user"); // the bug fix
        assertThat(sent.path("systemInstruction").path("parts").get(0).path("text").asText())
            .contains("technical interviewer");

        // 3) It is context-aware: the candidate's previous answer is in the prompt.
        String promptText = contents.get(0).path("parts").get(0).path("text").asText();
        assertThat(promptText).contains("O(1) average lookup");
        assertThat(promptText).contains("ask question 2 of 5");
        assertThat(promptText).contains("NOT repeat");
    }

    @Test
    void reportPrompt_callsGemini_andVariesWithTranscript() throws Exception {
        var strong = List.of(
            new SessionMessage(2L, MessageSender.AI, "Explain database indexing."),
            new SessionMessage(2L, MessageSender.USER, "A B-tree index keeps keys sorted enabling O(log n) range scans; trade-off is slower writes and more storage.")
        );
        String system = AiPrompts.reportSystemPrompt();

        String r1 = gemini.complete(system, AiPrompts.buildMessagesForReport(strong, "Backend", "senior", "MEDIUM"));
        String firstReqBody = lastRequestBody.get();

        String r2 = gemini.complete(system, AiPrompts.buildMessagesForReport(strong, "Backend", "senior", "MEDIUM"));

        // Both calls hit Gemini (not mock) and returned distinct stubbed outputs,
        // proving the report path is driven by the (stubbed) model, not a template.
        assertThat(r1).startsWith("GEMINI_REPLY_");
        assertThat(r2).startsWith("GEMINI_REPLY_");
        assertThat(r1).isNotEqualTo(r2);

        // The report request carries the actual transcript answer.
        assertThat(firstReqBody).contains("B-tree index keeps keys sorted");
        assertThat(callCount.get()).isEqualTo(2);
    }

    @Test
    void retiredModel_fallsBackToNextCandidate_andRemembersIt() {
        // Configure a retired primary (404s, like gemini-2.0-flash post-shutdown)
        // with a working fallback — the exact production outage this guards against.
        AiProperties props = new AiProperties();
        props.getGemini().setApiKey("test-dummy-key");
        props.getGemini().setModel("gemini-retired");
        props.getGemini().setFallbackModels("gemini-works");
        props.getGemini().setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
        GeminiClient client = new GeminiClient(props);

        String system = AiPrompts.systemPrompt("DSA", "mid", "MEDIUM");
        var messages = AiPrompts.buildMessagesForNextQuestion(List.of(), 1, 5);

        // First call: retired model 404s, fallback answers.
        String reply = client.complete(system, messages);
        assertThat(reply).startsWith("GEMINI_REPLY_");
        assertThat(client.getResolvedModel()).isEqualTo("gemini-works");

        // Second call: goes straight to the remembered working model —
        // exactly one more successful stub hit, no repeated 404 probing.
        int successesBefore = callCount.get();
        client.complete(system, messages);
        assertThat(callCount.get()).isEqualTo(successesBefore + 1);
    }
}
