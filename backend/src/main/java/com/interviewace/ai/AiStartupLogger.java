package com.interviewace.ai;

import com.interviewace.ai.config.AiProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Logs which AI provider the Interview module will use, once on startup, so the
 * active provider is visible at the top of the Render logs — making it obvious
 * whether production is running real Gemini or the mock fallback.
 */
@Component
public class AiStartupLogger {

    private static final Logger log = LoggerFactory.getLogger(AiStartupLogger.class);

    private final AiProperties props;

    public AiStartupLogger(AiProperties props) {
        this.props = props;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void logProvider() {
        String active = props.useRealGemini() ? "GEMINI (model=" + props.getGemini().getModel() + ")"
            : props.useRealAnthropic() ? "ANTHROPIC"
            : "MOCK";
        if (props.useRealGemini()) {
            log.info("AI Interview provider active: {} — real AI question & report generation enabled.", active);
        } else {
            log.warn("AI Interview provider active: {} — NO real AI key detected; interviews/reports use the mock fallback. "
                + "Set GEMINI_API_KEY to enable real Gemini.", active);
        }
    }
}
