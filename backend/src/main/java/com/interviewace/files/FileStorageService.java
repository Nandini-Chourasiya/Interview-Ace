package com.interviewace.files;

import com.interviewace.common.ApiException;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@EnableConfigurationProperties(FileProperties.class)
public class FileStorageService {

    private static final long MAX_AVATAR_BYTES = 5L * 1024 * 1024;
    private static final long MAX_RESUME_BYTES = 10L * 1024 * 1024;
    private static final List<String> AVATAR_TYPES = List.of("image/png", "image/jpeg", "image/webp");
    private static final List<String> RESUME_TYPES = List.of("application/pdf");

    private final FileProperties props;
    private final com.cloudinary.Cloudinary cloudinary; // null unless CLOUDINARY_URL is set

    public FileStorageService(FileProperties props,
                              org.springframework.beans.factory.ObjectProvider<com.cloudinary.Cloudinary> cloudinaryProvider,
                              SupabaseStorageClient supabase) {
        this.props = props;
        this.cloudinary = cloudinaryProvider.getIfAvailable();
        this.supabase = supabase;
    }

    private final SupabaseStorageClient supabase;

    public String saveAvatar(Long userId, MultipartFile file) {
        validate(file, AVATAR_TYPES, MAX_AVATAR_BYTES, "avatar");
        return store("avatars", userId, file);
    }

    /**
     * Saves a résumé to PRIVATE storage and returns its locator — never a public
     * URL. A résumé carries name, phone, employment history and often an
     * address, so it gets the same treatment as a verification document rather
     * than the public treatment given to avatars.
     */
    public String saveResume(Long userId, MultipartFile file) {
        validate(file, RESUME_TYPES, MAX_RESUME_BYTES, "resume");
        return storePrivate(RESUME_DIR, userId, file, "resume");
    }

    /**
     * Locates a résumé stored before private storage existed. Only the filename
     * is carried over from the old public URL, which makes this independent of
     * which backend wrote it (Supabase public, Cloudinary or local disk) — all
     * three end their URL with {@code /resumes/<filename>}. The object itself is
     * copied into private storage as an operational step; this resolves where to
     * look for it.
     *
     * @return the private locator, or null if the URL is not a résumé URL
     */
    public String resolveLegacyResumePath(String legacyUrl) {
        if (legacyUrl == null || legacyUrl.isBlank()) return null;
        String marker = "/" + RESUME_DIR + "/";
        int at = legacyUrl.lastIndexOf(marker);
        if (at < 0) return null;
        String fileName = legacyUrl.substring(at + marker.length());
        // Reject anything that is not a bare filename — the value came from the
        // database, but it originated as a URL and must not become a path.
        if (fileName.isBlank() || fileName.contains("/") || fileName.contains("..")) return null;
        return privateLocator(RESUME_DIR + "/" + fileName);
    }

    /* ── Private verification documents ──────────────────────────────────────
       Everything under storageRoot is served publicly at /files/** — so
       verification documents (IDs, salary slips…) are stored in a SIBLING
       private root that no static handler maps. They are only ever streamed
       through the authenticated download endpoint (owner or admin), and are
       deliberately kept on local disk even when Cloudinary is configured,
       because Cloudinary URLs are public. */

    private static final List<String> VERIFICATION_TYPES =
        List.of("application/pdf", "image/png", "image/jpeg", "image/webp");
    private static final long MAX_VERIFICATION_BYTES = 10L * 1024 * 1024;

    private Path privateRoot() {
        Path publicRoot = Path.of(props.getStorageRoot()).toAbsolutePath().normalize();
        return publicRoot.getParent() == null
            ? publicRoot.resolveSibling("private")
            : publicRoot.getParent().resolve("private");
    }

    /** Marker prefix for paths stored in the private Supabase bucket. */
    private static final String SUPABASE_PREFIX = "sb:";

    /**
     * Saves to private storage; returns the stored path. Supabase (private
     * bucket, durable) when configured — paths are prefixed "sb:" — otherwise
     * the local private root.
     */
    public String saveVerificationDocument(Long userId, MultipartFile file) {
        validate(file, VERIFICATION_TYPES, MAX_VERIFICATION_BYTES, "document");
        return storePrivate("verification", userId, file, "document");
    }

    /** Subdirectory holding résumés in private storage. */
    private static final String RESUME_DIR = "resumes";

    /**
     * Writes to private storage: the Supabase private bucket when configured,
     * otherwise the local private root. Cloudinary is deliberately never used
     * here — its URLs are public.
     */
    private String storePrivate(String subdir, Long userId, MultipartFile file, String label) {
        String ext = extensionOf(file.getOriginalFilename());
        String fileName = userId + "-" + UUID.randomUUID() + (ext.isEmpty() ? "" : "." + ext);
        if (supabase.isConfigured()) {
            try {
                return SUPABASE_PREFIX + supabase.upload(subdir + "/" + fileName,
                    file.getBytes(), file.getContentType());
            } catch (IOException e) {
                throw new RuntimeException("Failed to read uploaded " + label, e);
            }
        }
        try {
            Path dir = privateRoot().resolve(subdir);
            Files.createDirectories(dir);
            Files.copy(file.getInputStream(), dir.resolve(fileName), StandardCopyOption.REPLACE_EXISTING);
            return subdir + "/" + fileName;
        } catch (IOException e) {
            throw new RuntimeException("Failed to store " + label, e);
        }
    }

    /** The locator a private object would have under the active backend. */
    private String privateLocator(String objectPath) {
        return supabase.isConfigured() ? SUPABASE_PREFIX + objectPath : objectPath;
    }

    /** Reads a private file previously saved by saveVerificationDocument. */
    public byte[] readPrivateFile(String storedPath) {
        if (storedPath.startsWith(SUPABASE_PREFIX)) {
            return supabase.download(storedPath.substring(SUPABASE_PREFIX.length()));
        }
        try {
            Path root = privateRoot();
            Path target = root.resolve(storedPath).normalize();
            if (!target.startsWith(root)) { // path traversal guard
                throw ApiException.badRequest("Invalid file path");
            }
            return Files.readAllBytes(target);
        } catch (IOException e) {
            throw ApiException.notFound("Document file");
        }
    }

    /** Best-effort removal of a private file (document deleted by its owner). */
    public void deletePrivateFile(String storedPath) {
        try {
            if (storedPath.startsWith(SUPABASE_PREFIX)) {
                supabase.delete(storedPath.substring(SUPABASE_PREFIX.length()));
                return;
            }
            Path root = privateRoot();
            Path target = root.resolve(storedPath).normalize();
            if (target.startsWith(root)) Files.deleteIfExists(target);
        } catch (IOException ignored) {
            // best-effort: an orphaned file is harmless; the DB row is the truth
        }
    }

    private void validate(MultipartFile file, List<String> allowedTypes, long maxBytes, String label) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("File is required");
        }
        if (file.getSize() > maxBytes) {
            throw ApiException.badRequest(label + " exceeds " + (maxBytes / 1024 / 1024) + "MB limit");
        }
        String type = file.getContentType();
        if (type == null || !allowedTypes.contains(type.toLowerCase(Locale.ROOT))) {
            throw ApiException.badRequest("Unsupported " + label + " content type: " + type);
        }
    }

    private String store(String subdir, Long userId, MultipartFile file) {
        // Prefer Supabase public storage, then Cloudinary; else local disk.
        if (supabase.isPublicConfigured()) {
            return storeOnSupabase(subdir, userId, file);
        }
        if (cloudinary != null) {
            return storeOnCloudinary(subdir, userId, file);
        }
        try {
            Path root = Path.of(props.getStorageRoot(), subdir);
            Files.createDirectories(root);
            String ext = extensionOf(file.getOriginalFilename());
            String fileName = userId + "-" + UUID.randomUUID() + (ext.isEmpty() ? "" : "." + ext);
            Path target = root.resolve(fileName);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return props.getPublicBaseUrl() + "/" + subdir + "/" + fileName;
        } catch (IOException e) {
            throw new RuntimeException("Failed to store file", e);
        }
    }

    private String storeOnSupabase(String subdir, Long userId, MultipartFile file) {
        try {
            // Keep the extension for a clean URL; the real Content-Type is what
            // makes a resume PDF render inline in the browser instead of downloading.
            String ext = extensionOf(file.getOriginalFilename());
            String objectPath = subdir + "/" + userId + "-" + UUID.randomUUID() + (ext.isEmpty() ? "" : "." + ext);
            return supabase.uploadPublic(objectPath, file.getBytes(), file.getContentType());
        } catch (IOException e) {
            throw new RuntimeException("Failed to read uploaded file", e);
        }
    }

    @SuppressWarnings("unchecked")
    private String storeOnCloudinary(String subdir, Long userId, MultipartFile file) {
        try {
            // Resumes (PDFs) must be uploaded as "raw"; images use "image".
            String resourceType = "resumes".equals(subdir) ? "raw" : "image";
            var options = com.cloudinary.utils.ObjectUtils.asMap(
                "folder", "interviewace/" + subdir,
                "public_id", userId + "-" + UUID.randomUUID(),
                "resource_type", resourceType,
                "overwrite", true
            );
            var result = cloudinary.uploader().upload(file.getBytes(), options);
            return String.valueOf(result.get("secure_url"));
        } catch (IOException e) {
            throw new RuntimeException("Failed to upload to Cloudinary", e);
        }
    }

    /**
     * Extracts the file extension from a client-supplied filename. The result
     * is used to build an on-disk path, so it is strictly whitelisted to
     * short alphanumerics — anything else (path separators, dots, "..")
     * yields an empty extension instead of reaching the filesystem.
     */
    private String extensionOf(String name) {
        if (name == null) return "";
        int idx = name.lastIndexOf('.');
        if (idx < 0 || idx == name.length() - 1) return "";
        String ext = name.substring(idx + 1).toLowerCase(Locale.ROOT);
        return ext.matches("[a-z0-9]{1,10}") ? ext : "";
    }
}
