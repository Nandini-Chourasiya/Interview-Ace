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
 */
@RestController
@RequestMapping("/api/ai/health")
public class AiHealthController {

    private final AiProperties props;

    public AiHealthController(AiProperties props) {
        this.props = props;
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
        return body;
    }
}
