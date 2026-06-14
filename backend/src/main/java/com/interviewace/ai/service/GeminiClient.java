package com.interviewace.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.ai.config.AiProperties;
import com.interviewace.common.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Wraps Google Gemini's generateContent API.
 *
 *   POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key=API_KEY
 *   { systemInstruction: { parts: [{text}] }, contents: [{role, parts: [{text}]}] }
 *
 * Caller must check {@link AiProperties#useRealGemini()} before invoking.
 */
@Service
public class GeminiClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);

    private final AiProperties props;
    private final WebClient webClient;
    private final ObjectMapper mapper = new ObjectMapper();

    public GeminiClient(AiProperties props) {
        this.props = props;
        this.webClient = WebClient.builder()
            .baseUrl(props.getGemini().getBaseUrl())
            .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
            .build();
    }

    /**
     * Translate Anthropic-style messages ({role: "user"|"assistant", content}) into Gemini's
     * contents array, then call generateContent. Returns the text of the first candidate.
     */
    public String complete(String system, List<Map<String, String>> messages) {
        if (!props.useRealGemini()) {
            throw new IllegalStateException("Gemini not configured — caller must check useRealGemini()");
        }
        try {
            // Map our role names to Gemini's: user → user, assistant → model
            var contents = new ArrayList<Map<String, Object>>();
            for (Map<String, String> m : messages) {
                String role = m.get("role");
                String geminiRole = "assistant".equals(role) ? "model" : "user";
                contents.add(Map.of(
                    "role", geminiRole,
                    "parts", List.of(Map.of("text", m.get("content")))
                ));
            }
            // Gemini rejects a contents array that doesn't start with a `user` turn
            // (HTTP 400). Drop any leading `model` turns so a transcript that opens
            // with the AI's question can never trigger a silent fallback to mock.
            while (!contents.isEmpty() && "model".equals(contents.get(0).get("role"))) {
                contents.remove(0);
            }

            var body = new java.util.HashMap<String, Object>();
            body.put("contents", contents);
            if (system != null && !system.isBlank()) {
                body.put("systemInstruction", Map.of("parts", List.of(Map.of("text", system))));
            }
            body.put("generationConfig", Map.of(
                "maxOutputTokens", props.getGemini().getMaxTokens(),
                "temperature", 0.7
            ));

            String json = mapper.writeValueAsString(body);

            String response = webClient.post()
                .uri(uriBuilder -> uriBuilder
                    .path("/v1beta/models/{model}:generateContent")
                    .queryParam("key", props.getGemini().getApiKey())
                    .build(props.getGemini().getModel()))
                .bodyValue(json)
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(45))
                .block();

            JsonNode root = mapper.readTree(response);
            JsonNode candidates = root.path("candidates");
            if (candidates.isArray() && candidates.size() > 0) {
                JsonNode parts = candidates.get(0).path("content").path("parts");
                if (parts.isArray() && parts.size() > 0) {
                    return parts.get(0).path("text").asText("").trim();
                }
            }
            // Surface Gemini's error block when present
            JsonNode err = root.path("error");
            if (!err.isMissingNode()) {
                throw ApiException.badRequest("Gemini error: " + err.path("message").asText("unknown"));
            }
            throw ApiException.badRequest("Gemini returned empty response");
        } catch (WebClientResponseException e) {
            log.error("Gemini call failed [{}]: {}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new ApiException(
                e.getStatusCode().is5xxServerError()
                    ? org.springframework.http.HttpStatus.BAD_GATEWAY
                    : org.springframework.http.HttpStatus.BAD_REQUEST,
                "Gemini API error: " + e.getStatusCode().value()
            );
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.error("Gemini call exception", e);
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                "Failed to reach Gemini: " + e.getMessage());
        }
    }
}
