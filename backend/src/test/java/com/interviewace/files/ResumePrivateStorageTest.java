package com.interviewace.files;

import com.interviewace.common.ApiException;
import com.interviewace.user.DeveloperProfileRepository;
import com.interviewace.user.UserRepository;
import com.interviewace.user.UserService;
import com.interviewace.user.domain.DeveloperProfile;
import com.interviewace.user.domain.Role;
import com.interviewace.user.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Résumés carry name, phone, employment history and often an address. They must
 * never be reachable without authentication, which means the stored locator must
 * never be a public URL and reads must go through private storage.
 *
 * Supabase is unconfigured in tests, so {@code FileStorageService} uses the local
 * private root — the same code path production uses when Supabase is absent, and
 * the same one verification documents already rely on.
 */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:resumeprivacy;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
})
@ActiveProfiles("dev")
@Transactional
class ResumePrivateStorageTest {

    @Autowired FileStorageService files;
    @Autowired UserService userService;
    @Autowired UserRepository users;
    @Autowired DeveloperProfileRepository devProfiles;

    private static final byte[] PDF = "%PDF-1.4 resume bytes".getBytes();

    private User developer() {
        User u = new User();
        u.setEmail("dev-" + UUID.randomUUID() + "@test.local");
        u.setName("Dev");
        u.setRole(Role.DEVELOPER);
        u.setPasswordHash("x");
        u = users.save(u);
        DeveloperProfile p = new DeveloperProfile();
        p.setUserId(u.getId());
        devProfiles.save(p);
        return u;
    }

    private static MockMultipartFile pdf() {
        return new MockMultipartFile("file", "cv.pdf", "application/pdf", PDF);
    }

    // ── the core guarantee ───────────────────────────────────────────────────

    @Test
    void savedResumeLocatorIsNeverAPublicUrl() {
        String stored = files.saveResume(developer().getId(), pdf());

        assertFalse(stored.startsWith("http"), "must not be a URL: " + stored);
        assertFalse(stored.contains("/object/public/"), "must not point at a public bucket: " + stored);
        assertTrue(stored.startsWith("resumes/") || stored.startsWith("sb:resumes/"), stored);
    }

    @Test
    void savedResumeIsReadableBackThroughPrivateStorage() {
        String stored = files.saveResume(developer().getId(), pdf());
        assertArrayEquals(PDF, files.readPrivateFile(stored));
    }

    @Test
    void uploadRecordsThePrivatePathAndLeavesTheLegacyColumnUntouched() {
        User u = developer();
        String stored = files.saveResume(u.getId(), pdf());
        userService.updateResumePath(u.getId(), stored);

        DeveloperProfile p = devProfiles.findById(u.getId()).orElseThrow();
        assertEquals(stored, p.getResumePath());
        // Additive by design: rolling the code back must not have lost anything.
        assertNull(p.getResumeUrl());
        assertEquals(stored, userService.resumeStoredPath(u.getId()));
    }

    // ── legacy rows written before private storage existed ───────────────────

    @Test
    void legacyPublicUrlsResolveToAPrivateLocator() {
        // Every previous backend ends its URL with /resumes/<filename>.
        String supabase = "https://x.supabase.co/storage/v1/object/public/pub/resumes/7-abc.pdf";
        String cloudinary = "https://res.cloudinary.com/c/raw/upload/v1/interviewace/resumes/7-abc.pdf";
        String local = "http://localhost:8080/files/resumes/7-abc.pdf";

        for (String url : new String[] { supabase, cloudinary, local }) {
            String resolved = files.resolveLegacyResumePath(url);
            assertNotNull(resolved, "should resolve: " + url);
            assertTrue(resolved.endsWith("resumes/7-abc.pdf"), resolved);
            assertFalse(resolved.startsWith("http"), resolved);
        }
    }

    @Test
    void legacyRowIsUsedWhenNoPrivatePathExists() {
        User u = developer();
        DeveloperProfile p = devProfiles.findById(u.getId()).orElseThrow();
        p.setResumeUrl("https://x.supabase.co/storage/v1/object/public/pub/resumes/9-xyz.pdf");
        devProfiles.save(p);

        assertTrue(userService.resumeStoredPath(u.getId()).endsWith("resumes/9-xyz.pdf"));
        assertTrue(userService.hasResume(u.getId()));
    }

    @Test
    void newPathWinsOverALegacyUrl() {
        User u = developer();
        DeveloperProfile p = devProfiles.findById(u.getId()).orElseThrow();
        p.setResumeUrl("https://x.supabase.co/storage/v1/object/public/pub/resumes/old.pdf");
        p.setResumePath("resumes/new.pdf");
        devProfiles.save(p);

        assertEquals("resumes/new.pdf", userService.resumeStoredPath(u.getId()));
    }

    // ── hostile input ────────────────────────────────────────────────────────

    @Test
    void legacyResolverRejectsTraversalAndNonResumeUrls() {
        assertNull(files.resolveLegacyResumePath(null));
        assertNull(files.resolveLegacyResumePath(""));
        assertNull(files.resolveLegacyResumePath("https://x/avatars/1.png"));
        // A nested path must not become a filesystem path.
        assertNull(files.resolveLegacyResumePath("https://x/resumes/../../etc/passwd"));
        assertNull(files.resolveLegacyResumePath("https://x/resumes/sub/dir.pdf"));
    }

    @Test
    void aUserWithNoResumeIsNotFound() {
        User u = developer();
        assertFalse(userService.hasResume(u.getId()));
        assertThrows(ApiException.class, () -> userService.resumeStoredPath(u.getId()));
    }

    @Test
    void nonPdfUploadsAreStillRejected() {
        User u = developer();
        MockMultipartFile png = new MockMultipartFile("file", "x.png", "image/png", new byte[] { 1, 2 });
        assertThrows(ApiException.class, () -> files.saveResume(u.getId(), png));
    }
}
