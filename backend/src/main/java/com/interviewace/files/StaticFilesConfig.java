package com.interviewace.files;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Paths;

@Configuration
public class StaticFilesConfig implements WebMvcConfigurer {

    @Value("${interviewace.files.storage-root:./data/files}")
    private String storageRoot;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String location = "file:" + Paths.get(storageRoot).toAbsolutePath().normalize() + "/";
        registry.addResourceHandler("/files/**").addResourceLocations(location);
    }
}
