package com.interviewace.files;

import com.cloudinary.Cloudinary;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Provides a Cloudinary client ONLY when CLOUDINARY_URL is configured.
 * When absent, no bean is created and FileStorageService falls back to
 * local-disk storage — so local dev keeps working with zero config.
 *
 * Set CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>
 */
@Configuration
@ConditionalOnProperty(name = "CLOUDINARY_URL")
public class CloudinaryConfig {

    @Bean
    public Cloudinary cloudinary() {
        // The SDK reads the CLOUDINARY_URL environment variable automatically.
        return new Cloudinary();
    }
}
