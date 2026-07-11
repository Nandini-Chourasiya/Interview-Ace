package com.interviewace.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "interviewace.ai")
public class AiProperties {

    /** "gemini", "anthropic", or "mock". Auto-picks whichever has a key. */
    private String provider = "anthropic";

    /**
     * When true, the mock provider may serve questions/reports if no real
     * provider is configured or all real providers fail. Meant for local
     * development only — in production this stays false so users never
     * receive fabricated questions or demo scores.
     */
    private boolean allowMock = false;

    private final Anthropic anthropic = new Anthropic();
    private final Gemini gemini = new Gemini();

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public boolean isAllowMock() { return allowMock; }
    public void setAllowMock(boolean allowMock) { this.allowMock = allowMock; }
    public Anthropic getAnthropic() { return anthropic; }
    public Gemini getGemini() { return gemini; }

    /** True when running with a real Gemini key. Preferred when configured. */
    public boolean useRealGemini() {
        return gemini.apiKey != null && !gemini.apiKey.isBlank();
    }

    /** True when running with a real Anthropic key. */
    public boolean useRealAnthropic() {
        return anthropic.apiKey != null && !anthropic.apiKey.isBlank();
    }

    /** True when at least one real provider is configured. */
    public boolean useRealAi() {
        return useRealGemini() || useRealAnthropic();
    }

    public static class Anthropic {
        private String apiKey = "";
        // claude-3-5-sonnet was retired in Oct 2025 and now 404s.
        private String model = "claude-opus-4-8";
        private int maxTokens = 1024;
        private String baseUrl = "https://api.anthropic.com";

        public String getApiKey() { return apiKey; }
        public void setApiKey(String apiKey) { this.apiKey = apiKey; }
        public String getModel() { return model; }
        public void setModel(String model) { this.model = model; }
        public int getMaxTokens() { return maxTokens; }
        public void setMaxTokens(int maxTokens) { this.maxTokens = maxTokens; }
        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
    }

    public static class Gemini {
        private String apiKey = "";
        private String model = "gemini-flash-latest";
        /**
         * Comma-separated models tried in order when the configured model
         * answers 404 (Google retires Gemini models on a rolling schedule;
         * a retired model must degrade to the next one, not kill the module).
         */
        private String fallbackModels = "gemini-3.5-flash,gemini-2.5-flash,gemini-2.5-flash-lite";
        private int maxTokens = 1024;
        private String baseUrl = "https://generativelanguage.googleapis.com";

        public String getApiKey() { return apiKey; }
        public void setApiKey(String apiKey) { this.apiKey = apiKey; }
        public String getModel() { return model; }
        public void setModel(String model) { this.model = model; }
        public String getFallbackModels() { return fallbackModels; }
        public void setFallbackModels(String fallbackModels) { this.fallbackModels = fallbackModels; }
        public int getMaxTokens() { return maxTokens; }
        public void setMaxTokens(int maxTokens) { this.maxTokens = maxTokens; }
        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }

        /** Configured model first, then fallbacks, deduplicated, order kept. */
        public java.util.List<String> candidateModels() {
            var out = new java.util.LinkedHashSet<String>();
            if (model != null && !model.isBlank()) out.add(model.trim());
            if (fallbackModels != null) {
                for (String m : fallbackModels.split(",")) {
                    if (!m.isBlank()) out.add(m.trim());
                }
            }
            return java.util.List.copyOf(out);
        }
    }
}
