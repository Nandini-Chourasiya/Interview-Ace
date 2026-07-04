package com.interviewace.security;

import com.interviewace.common.ratelimit.RateLimitFilter;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.CorsFilter;

@Configuration
@EnableMethodSecurity
@EnableConfigurationProperties(JwtProperties.class)
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration cfg) throws Exception {
        return cfg.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtFilter, CorsFilter corsFilter,
                                           RateLimitFilter rateLimit, Environment env) throws Exception {
        // The H2 console (and the frame-options relaxation it needs) exists
        // only in the dev profile; prod keeps clickjacking protection on and
        // no permit-all rule for /h2-console.
        boolean dev = env.acceptsProfiles(Profiles.of("dev"));
        http
            .csrf(csrf -> csrf.disable())
            .cors(c -> {})
            .addFilterBefore(corsFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(rateLimit, UsernamePasswordAuthenticationFilter.class)
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> {
                auth.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                    .requestMatchers(
                        "/api/auth/**",
                        "/api/payments/webhook",
                        "/actuator/health/**",
                        "/actuator/info",
                        "/v3/api-docs/**",
                        "/docs/**",
                        "/files/**",
                        "/ws/**",
                        "/ws-native/**"
                    ).permitAll()
                    .requestMatchers(HttpMethod.GET, "/api/professionals/**", "/api/posts/**", "/api/leaderboard/**", "/api/public/**").permitAll();
                if (dev) auth.requestMatchers("/h2-console/**").permitAll();
                auth.anyRequest().authenticated();
            })
            .headers(h -> {
                if (dev) h.frameOptions(f -> f.sameOrigin()); // H2 console renders in a frame
            })
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
