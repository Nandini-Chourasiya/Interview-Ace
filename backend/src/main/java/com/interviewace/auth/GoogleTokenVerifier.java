package com.interviewace.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewace.common.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.Duration;

/**
 * Verifies a Google OAuth ID token by calling Google's tokeninfo endpoint.
 * Returns parsed payload (email, name, picture, sub).
 *
 * No SDK dependency — keeps the dep tree tight.
 */
@Component
public class GoogleTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(GoogleTokenVerifier.class);
    private static final String TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";

    private final WebClient client = WebClient.builder().baseUrl(TOKENINFO_URL).build();
    private final ObjectMapper mapper = new ObjectMapper();
    private final String expectedAudience;

    public GoogleTokenVerifier(@Value("${interviewace.google.client-id:}") String expectedAudience) {
        this.expectedAudience = expectedAudience;
    }

    public Payload verify(String idToken) {
        try {
            String body = client.get()
                .uri(uriBuilder -> uriBuilder.queryParam("id_token", idToken).build())
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(10))
                .block();
            JsonNode n = mapper.readTree(body);
            if (n.has("error") || n.has("error_description")) {
                throw ApiException.unauthorized("Invalid Google token: " + n.path("error_description").asText("error"));
            }
            String aud = n.path("aud").asText();
            if (expectedAudience != null && !expectedAudience.isBlank() && !expectedAudience.equals(aud)) {
                log.warn("Google token audience mismatch: got {}, expected {}", aud, expectedAudience);
                throw ApiException.unauthorized("Google token audience mismatch");
            }
            boolean emailVerified = n.path("email_verified").asBoolean(false)
                || "true".equalsIgnoreCase(n.path("email_verified").asText(""));
            return new Payload(
                n.path("sub").asText(""),
                n.path("email").asText("").toLowerCase().trim(),
                n.path("name").asText(""),
                n.path("picture").asText(null),
                emailVerified
            );
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Google token verification failed", e);
            throw ApiException.unauthorized("Could not verify Google token");
        }
    }

    public record Payload(String sub, String email, String name, String pictureUrl, boolean emailVerified) {}
}
