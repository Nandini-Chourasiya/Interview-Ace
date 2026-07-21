package com.interviewace.settings;

import com.interviewace.audit.AuditService;
import com.interviewace.settings.PlatformSettingsService.EffectiveSetting;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Admin console for operational parameters (commission, thresholds, policies). */
@RestController
@RequestMapping("/api/admin/settings")
@PreAuthorize("hasRole('ADMIN')")
public class PlatformSettingsController {

    private final PlatformSettingsService settings;
    private final AuditService audit;

    public PlatformSettingsController(PlatformSettingsService settings, AuditService audit) {
        this.settings = settings;
        this.audit = audit;
    }

    /** Every operational setting with its effective value and default. */
    @GetMapping
    public List<EffectiveSetting> list() {
        return settings.effective();
    }

    /** Set one setting (body: {"key": "...", "value": "..."}); returns the full list. */
    @PutMapping
    public List<EffectiveSetting> set(@RequestBody Map<String, String> body) {
        String key = body.get("key");
        String value = body.get("value");
        List<EffectiveSetting> updated = settings.set(key, value);
        audit.log("SETTING_CHANGED", "setting", null, key + " = " + value);
        return updated;
    }
}
