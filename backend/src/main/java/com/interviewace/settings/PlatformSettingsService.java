package com.interviewace.settings;

import com.interviewace.common.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Admin-editable operational parameters with a compiled-in fallback. Consumers
 * (settlement, verification) call the typed getters passing THEIR env default;
 * a stored override wins, otherwise the env default is returned — so behaviour
 * is unchanged until an admin sets a value.
 */
@Service
public class PlatformSettingsService {

    // Keys — keep in sync with the definitions below and the consuming services.
    public static final String COMMISSION_PERCENT = "commission_percent";
    public static final String MIN_ATTENDANCE_PERCENT = "min_attendance_percent";
    public static final String VERIFICATION_EXPIRY_DAYS = "verification_expiry_days";
    public static final String ESTIMATED_REVIEW_DAYS = "estimated_review_days";
    public static final String REFUND_POLICY = "refund_policy";

    /** Definition shown in the admin settings UI (label, help, default, type). */
    public record SettingDef(String key, String label, String description, String defaultValue, String type) {}

    /** Effective value = override when present, else the default. */
    public record EffectiveSetting(String key, String label, String description, String type,
                                   String defaultValue, String value, boolean overridden) {}

    private static final List<SettingDef> DEFS = List.of(
        new SettingDef(COMMISSION_PERCENT, "Platform commission (%)",
            "Cut taken from each professional settlement.", "8.5", "decimal"),
        new SettingDef(MIN_ATTENDANCE_PERCENT, "Minimum attendance (%)",
            "Below this, a settlement is held for manual review instead of auto-approved.", "80", "int"),
        new SettingDef(VERIFICATION_EXPIRY_DAYS, "Verification validity (days)",
            "How long a professional's verification stays valid before it lapses.", "730", "int"),
        new SettingDef(ESTIMATED_REVIEW_DAYS, "Estimated review time (days)",
            "Fallback shown to professionals awaiting verification.", "2", "int"),
        new SettingDef(REFUND_POLICY, "Refund policy note",
            "Informational note surfaced in refund messaging.", "Full refund on professional no-show or cancellation.", "text")
    );

    private final PlatformSettingRepository repo;

    public PlatformSettingsService(PlatformSettingRepository repo) {
        this.repo = repo;
    }

    /* ── typed reads (consumers pass their own env default) ── */

    public String get(String key) {
        return repo.findById(key).map(PlatformSetting::getValue).orElse(null);
    }

    public BigDecimal getDecimal(String key, BigDecimal dflt) {
        String v = get(key);
        if (v == null || v.isBlank()) return dflt;
        try { return new BigDecimal(v.trim()); } catch (NumberFormatException e) { return dflt; }
    }

    public int getInt(String key, int dflt) {
        String v = get(key);
        if (v == null || v.isBlank()) return dflt;
        try { return Integer.parseInt(v.trim()); } catch (NumberFormatException e) { return dflt; }
    }

    /* ── admin surface ── */

    @Transactional(readOnly = true)
    public List<EffectiveSetting> effective() {
        return DEFS.stream().map(d -> {
            String ov = get(d.key());
            return new EffectiveSetting(d.key(), d.label(), d.description(), d.type(),
                d.defaultValue(), ov != null ? ov : d.defaultValue(), ov != null);
        }).toList();
    }

    @Transactional
    public List<EffectiveSetting> set(String key, String value) {
        SettingDef def = DEFS.stream().filter(d -> d.key().equals(key)).findFirst()
            .orElseThrow(() -> ApiException.badRequest("Unknown setting: " + key));
        String v = value == null ? "" : value.trim();
        validate(def, v);
        PlatformSetting s = repo.findById(key).orElseGet(() -> new PlatformSetting(key));
        s.setValue(v);
        s.setUpdatedAt(Instant.now());
        repo.save(s);
        return effective();
    }

    private void validate(SettingDef def, String v) {
        switch (def.type()) {
            case "decimal" -> {
                BigDecimal d;
                try { d = new BigDecimal(v); } catch (Exception e) { throw ApiException.badRequest(def.label() + " must be a number"); }
                if (d.signum() < 0 || d.compareTo(BigDecimal.valueOf(100)) > 0) throw ApiException.badRequest(def.label() + " must be between 0 and 100");
            }
            case "int" -> {
                int n;
                try { n = Integer.parseInt(v); } catch (Exception e) { throw ApiException.badRequest(def.label() + " must be a whole number"); }
                if (n < 0) throw ApiException.badRequest(def.label() + " can't be negative");
            }
            default -> {
                if (v.isBlank()) throw ApiException.badRequest(def.label() + " can't be empty");
            }
        }
    }
}
