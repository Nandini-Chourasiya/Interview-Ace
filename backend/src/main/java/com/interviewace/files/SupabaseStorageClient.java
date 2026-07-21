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
    private final String bucket;       // PRIVATE bucket (verification docs)
    private final String publicBucket; // PUBLIC bucket (avatars, resumes); blank = unused
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(10))
        .build();

    public SupabaseStorageClient(@Value("${interviewace.files.supabase.url:}") String baseUrl,
                                 @Value("${interviewace.files.supabase.service-key:}") String serviceKey,
                                 @Value("${interviewace.files.supabase.bucket:interviewace-verification}") String bucket,
                                 @Value("${interviewace.files.supabase.public-bucket:}") String publicBucket) {
        this.baseUrl = baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
        this.serviceKey = serviceKey == null ? "" : serviceKey.trim();
        this.bucket = bucket;
        this.publicBucket = publicBucket == null ? "" : publicBucket.trim();
        if (isConfigured()) {
            log.info("Supabase storage configured (private bucket '{}') — verification documents stored remotely", bucket);
            if (isPublicConfigured()) {
                log.info("Supabase public storage configured (public bucket '{}') — avatars & resumes stored remotely", this.publicBucket);
            }
        } else {
            log.info("Supabase storage not configured — files use Cloudinary/local fallbacks");
        }
    }

    public boolean isConfigured() {
        return !baseUrl.isBlank() && !serviceKey.isBlank();
    }

    /** True when a PUBLIC bucket is set — avatars/resumes can be stored on Supabase. */
    public boolean isPublicConfigured() {
        return isConfigured() && !publicBucket.isBlank();
    }

    /**
     * Uploads bytes to the PUBLIC bucket with their real content type (so a
     * resume PDF is served as application/pdf and renders inline), and returns
     * the public object URL that the frontend embeds directly.
     */
    public String uploadPublic(String objectPath, byte[] bytes, String contentType) {
        upload(publicBucket, objectPath, bytes, contentType);
        return baseUrl + "/storage/v1/object/public/" + publicBucket + "/" + objectPath;
    }

    /** Uploads bytes to the private bucket. Returns the object path. */
    public String upload(String objectPath, byte[] bytes, String contentType) {
        upload(bucket, objectPath, bytes, contentType);
        return objectPath;
    }

    /** Uploads bytes to a specific bucket (private or public). */
    private void upload(String targetBucket, String objectPath, byte[] bytes, String contentType) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/storage/v1/object/" + targetBucket + "/" + objectPath))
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
                    "File storage is temporarily unavailable — please try again");
            }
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
