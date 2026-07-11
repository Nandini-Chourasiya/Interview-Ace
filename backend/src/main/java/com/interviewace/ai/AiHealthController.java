package com.interviewace.ai;

import com.interviewace.ai.config.AiProperties;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Lightweight provider-health endpoint for the AI Interview module.
 * Lets us confirm in production which AI provider is actually active
 * (i.e. that we are NOT silently falling back to the mock provider).
 * Exposes only booleans + the model name — never the API key itself.
 *
 * Mounted under /api/public/** which is already permit-all, so it can be
 * checked with a single browser visit without authentication. No secrets
 * are exposed and no other module's security is affected.
 */
@RestController
@RequestMapping("/api/public/ai/health")
public class AiHealthController {

    private final AiProperties props;
    private final com.interviewace.ai.service.GeminiClient gemini;

    public AiHealthController(AiProperties props,
                              com.interviewace.ai.service.GeminiClient gemini) {
        this.props = props;
        this.gemini = gemini;
    }

    @GetMapping
    public Map<String, Object> health() {
        String active = props.useRealGemini() ? "gemini"
            : props.useRealAnthropic() ? "anthropic"
            : "mock";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("activeProvider", active);
        body.put("usingRealAi", props.useRealAi());
        body.put("geminiConfigured", props.useRealGemini());
        body.put("anthropicConfigured", props.useRealAnthropic());
        body.put("geminiModel", props.getGemini().getModel());
        // The model actually answering after 404-fallback (null until the
        // first successful call) — lets us see a silent model retirement.
        body.put("geminiResolvedModel", gemini.getResolvedModel());
        body.put("geminiFallbackModels", props.getGemini().getFallbackModels());
        return body;
    }
}
