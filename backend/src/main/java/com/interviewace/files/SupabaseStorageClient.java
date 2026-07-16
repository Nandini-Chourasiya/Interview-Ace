package com.interviewace.files;

import com.interviewace.common.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Minimal Supabase Storage client (REST, no SDK dependency) for PRIVATE
 * buckets. Used for verification documents: the bucket must NOT be public —
 * every read goes through the backend's authenticated download endpoint using
 * the service-role key, so document URLs are never exposed to clients.
 *
 * Unconfigured (no SUPABASE_URL / SUPABASE_SERVICE_KEY) → callers fall back to
 * local private-disk storage, which keeps dev environments dependency-free.
 */
@Component
public class SupabaseStorageClient {

    private static final Logger log = LoggerFactory.getLogger(SupabaseStorageClient.class);

    private final String baseUrl;      // e.g. https://xyzcompany.supabase.co
    private final String serviceKey;   // service_role key — server-side only
    private final String bucket;
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(10))
        .build();

    public SupabaseStorageClient(@Value("${interviewace.files.supabase.url:}") String baseUrl,
                                 @Value("${interviewace.files.supabase.service-key:}") String serviceKey,
                                 @Value("${interviewace.files.supabase.bucket:interviewace-verification}") String bucket) {
        this.baseUrl = baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
        this.serviceKey = serviceKey == null ? "" : serviceKey.trim();
        this.bucket = bucket;
        if (isConfigured()) {
            log.info("Supabase storage configured (bucket '{}') — verification documents stored remotely", bucket);
        } else {
            log.info("Supabase storage not configured — verification documents use local private disk");
        }
    }

    public boolean isConfigured() {
        return !baseUrl.isBlank() && !serviceKey.isBlank();
    }

    /** Uploads bytes to the private bucket. Returns the object path. */
    public String upload(String objectPath, byte[] bytes, String contentType) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/storage/v1/object/" + bucket + "/" + objectPath))
                .timeout(Duration.ofSeconds(30))
                .header("Authorization", "Bearer " + serviceKey)
                .header("apikey", serviceKey)
                .header("Content-Type", contentType == null ? "application/octet-stream" : contentType)
                .header("x-upsert", "true")
                .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                .build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) {
                log.error("Supabase upload failed ({}): {}", res.statusCode(), res.body());
                throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                    "Document storage is temporarily unavailable — please try again");
            }
            return objectPath;
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.error("Supabase upload failed", e);
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                "Document storage is temporarily unavailable — please try again");
        }
    }

    /** Downloads bytes from the private bucket (service-role auth). */
    public byte[] download(String objectPath) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/storage/v1/object/" + bucket + "/" + objectPath))
                .timeout(Duration.ofSeconds(30))
                .header("Authorization", "Bearer " + serviceKey)
                .header("apikey", serviceKey)
                .GET()
                .build();
            HttpResponse<byte[]> res = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() / 100 != 2) {
                throw ApiException.notFound("Document file");
            }
            return res.body();
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.error("Supabase download failed", e);
            throw ApiException.notFound("Document file");
        }
    }

    /** Best-effort delete; failures are logged, never propagated. */
    public void delete(String objectPath) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/storage/v1/object/" + bucket + "/" + objectPath))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + serviceKey)
                .header("apikey", serviceKey)
                .DELETE()
                .build();
            http.send(req, HttpResponse.BodyHandlers.discarding());
        } catch (Exception e) {
            log.warn("Supabase delete failed for {}: {}", objectPath, e.getMessage());
        }
    }
}
