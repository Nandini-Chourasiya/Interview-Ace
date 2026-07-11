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

    /**
     * The model that most recently answered successfully. Google retires
     * Gemini models on a rolling schedule and a retired model 404s on every
     * call — remembering the survivor means we pay the fallback probing cost
     * once per process, not once per request.
     */
    private volatile String resolvedModel = null;

    public GeminiClient(AiProperties props) {
        this.props = props;
        this.webClient = WebClient.builder()
            .baseUrl(props.getGemini().getBaseUrl())
            .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
            .build();
    }

    /** The model actually serving traffic (after any 404 fallback), or null before the first call. */
    public String getResolvedModel() { return resolvedModel; }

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
            String response = callWithModelFallback(json);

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

    /**
     * POST the request against the resolved model, or walk the configured
     * candidate list until one answers. Only a 404 (model retired/unknown)
     * advances to the next candidate — auth, quota and server errors abort
     * immediately, because they would fail identically on every model.
     */
    private String callWithModelFallback(String json) {
        var candidates = new java.util.ArrayList<String>();
        String remembered = resolvedModel;
        if (remembered != null) candidates.add(remembered);
        for (String m : props.getGemini().candidateModels()) {
            if (!candidates.contains(m)) candidates.add(m);
        }

        WebClientResponseException lastNotFound = null;
        for (String model : candidates) {
            try {
                String response = webClient.post()
                    .uri(uriBuilder -> uriBuilder
                        .path("/v1beta/models/{model}:generateContent")
                        .queryParam("key", props.getGemini().getApiKey())
                        .build(model))
                    .bodyValue(json)
                    .retrieve()
                    .bodyToMono(String.class)
                    .timeout(Duration.ofSeconds(45))
                    .block();
                if (!model.equals(resolvedModel)) {
                    if (!model.equals(props.getGemini().getModel())) {
                        log.warn("Gemini model '{}' unavailable — now serving with fallback model '{}'",
                            props.getGemini().getModel(), model);
                    }
                    resolvedModel = model;
                }
                return response;
            } catch (WebClientResponseException e) {
                if (e.getStatusCode().value() == 404) {
                    log.warn("Gemini model '{}' returned 404 (retired or unknown) — trying next candidate", model);
                    lastNotFound = e;
                    if (model.equals(resolvedModel)) resolvedModel = null; // stale memory
                    continue;
                }
                throw e;
            }
        }
        throw lastNotFound != null ? lastNotFound
            : new IllegalStateException("No Gemini candidate models configured");
    }
}
