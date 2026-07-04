package com.interviewace.common.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import java.util.List;

@Configuration
public class CorsConfig {

    @Value("${interviewace.cors.allowed-origins:http://localhost:5173}")
    private String allowedOriginsRaw;

    @Bean
    public CorsFilter corsFilter() {
        var source = new UrlBasedCorsConfigurationSource();
        var config = new CorsConfiguration();
        config.setAllowCredentials(true);

        // Build pattern list so credentials + explicit origins both work.
        // Always include localhost variants for dev. Production origins come
        // exclusively from interviewace.cors.allowed-origins (FRONTEND_URL):
        // do NOT trust wildcard TLDs like https://*.vercel.app — anyone can
        // register a free subdomain there, which combined with
        // allowCredentials widens the trusted-origin surface to strangers.
        var patterns = new java.util.ArrayList<String>();
        patterns.add("http://localhost:*");
        patterns.add("http://127.0.0.1:*");
        patterns.add("http://192.168.*:*");
        if (allowedOriginsRaw != null) {
            for (String s : allowedOriginsRaw.split("[,\\s]+")) {
                if (!s.isBlank()) patterns.add(s.trim());
            }
        }
        config.setAllowedOriginPatterns(patterns);
        config.setAllowedHeaders(List.of("*"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setExposedHeaders(List.of("Authorization", "Content-Disposition", "X-Request-Id"));
        config.setMaxAge(3600L);
        source.registerCorsConfiguration("/**", config);
        return new CorsFilter(source);
    }
}
