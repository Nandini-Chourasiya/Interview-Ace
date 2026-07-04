package com.interviewace;

import com.interviewace.ai.config.AiProperties;
import com.interviewace.payment.config.RazorpayProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableJpaAuditing
@EnableCaching
@EnableScheduling
@EnableAsync
@EnableConfigurationProperties({AiProperties.class, RazorpayProperties.class})
public class InterviewAceApplication {

    public static void main(String[] args) {
        SpringApplication.run(InterviewAceApplication.class, args);
    }
}
