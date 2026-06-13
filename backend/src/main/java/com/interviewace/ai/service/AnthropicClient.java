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
import java.util.List;
import java.util.Map;

/**
 * Wraps the Anthropic Messages API. When no API key is set, methods throw
 * — the caller (AiInterviewerService) must check {@link AiProperties#useRealAnthropic()}
 * and use mock answers instead.
 */
@Service
public class AnthropicClient {

    private static final Logger log = LoggerFactory.getLogger(AnthropicClient.class);
    private final AiProperties props;
    private final WebClient webClient;
    private final ObjectMapper mapper = new ObjectMapper();

    public AnthropicClient(AiProperties props) {
        this.props = props;
        this.webClient = WebClient.builder()
            .baseUrl(props.getAnthropic().getBaseUrl())
            .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
            .defaultHeader("anthropic-version", "2023-06-01")
            .build();
    }

    /**
     * Single call to Anthropic Messages API.
     * @param system system prompt
     * @param messages list of {role: "user"|"assistant", content: "..."}
     * @return text from the first content block
     */
    public String complete(String system, List<Map<String, String>> messages) {
        if (!props.useRealAnthropic()) {
            throw new IllegalStateException("Anthropic not configured — caller must check useRealAnthropic()");
        }
        try {
            String body = mapper.writeValueAsString(Map.of(
                "model", props.getAnthropic().getModel(),
                "max_tokens", props.getAnthropic().getMaxTokens(),
                "system", system,
                "messages", messages
            ));

            String json = webClient.post()
                .uri("/v1/messages")
                .header("x-api-key", props.getAnthropic().getApiKey())
                .bodyValue(body)
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(45))
                .block();

            JsonNode root = mapper.readTree(json);
            JsonNode content = root.path("content");
            if (content.isArray() && content.size() > 0) {
                return content.get(0).path("text").asText("").trim();
            }
            throw ApiException.badRequest("Anthropic returned empty response");
        } catch (WebClientResponseException e) {
            log.error("Anthropic call failed [{}]: {}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new ApiException(e.getStatusCode().is5xxServerError()
                ? org.springframework.http.HttpStatus.BAD_GATEWAY
                : org.springframework.http.HttpStatus.BAD_REQUEST,
                "Anthropic API error: " + e.getStatusCode().value());
        } catch (Exception e) {
            log.error("Anthropic call exception", e);
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                "Failed to reach Anthropic: " + e.getMessage());
        }
    }
}
