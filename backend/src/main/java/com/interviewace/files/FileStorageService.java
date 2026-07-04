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
                              org.springframework.beans.factory.ObjectProvider<com.cloudinary.Cloudinary> cloudinaryProvider) {
        this.props = props;
        this.cloudinary = cloudinaryProvider.getIfAvailable();
    }

    public String saveAvatar(Long userId, MultipartFile file) {
        validate(file, AVATAR_TYPES, MAX_AVATAR_BYTES, "avatar");
        return store("avatars", userId, file);
    }

    public String saveResume(Long userId, MultipartFile file) {
        validate(file, RESUME_TYPES, MAX_RESUME_BYTES, "resume");
        return store("resumes", userId, file);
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
        // Prefer Cloudinary when configured; otherwise fall back to local disk.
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
