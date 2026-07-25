package com.interviewace.settlement;

import com.interviewace.settlement.dto.FinanceAnalyticsDto;
import com.interviewace.settlement.dto.SettlementDetailDto;
import com.interviewace.settlement.dto.SettlementDto;
import com.interviewace.settlement.service.SettlementService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Admin settlement queue: review a completed session's attendance and payout
 * details, approve, transfer manually, and record the UTR. Admin-only — this
 * is the only API surface that ever exposes a professional's UPI/bank details
 * to anyone but the professional themself.
 */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class SettlementAdminController {

    private final SettlementService settlements;
    private final com.interviewace.audit.AuditService audit;

    public SettlementAdminController(SettlementService settlements,
                                     com.interviewace.audit.AuditService audit) {
        this.settlements = settlements;
        this.audit = audit;
    }

    /**
     * Paged settlement search.
     *  status: pending (default) | hold | paid | rejected | refund | all
     *  q:      professional/developer name, session id, or UTR
     *  from/to: ISO instants bounding createdAt · minNet/maxNet: paise bounds
     *  sort:   created (default) | amount | gross | status | paid  · dir: desc|asc
     */
    @GetMapping("/settlements")
    public Map<String, Object> list(@RequestParam(defaultValue = "pending") String status,
                                    @RequestParam(required = false) String q,
                                    @RequestParam(required = false) java.time.Instant from,
                                    @RequestParam(required = false) java.time.Instant to,
                                    @RequestParam(required = false) Long minNet,
                                    @RequestParam(required = false) Long maxNet,
                                    @RequestParam(defaultValue = "created") String sort,
                                    @RequestParam(defaultValue = "desc") String dir,
                                    @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "20") int size) {
        return settlements.search(status, q, from, to, minNet, maxNet, sort, dir, page, Math.min(size, 100));
    }

    /** Export the current filter as CSV or Excel (same params as the list). */
    @GetMapping("/settlements/export")
    public org.springframework.http.ResponseEntity<byte[]> export(
            @RequestParam(defaultValue = "pending") String status,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) java.time.Instant from,
            @RequestParam(required = false) java.time.Instant to,
            @RequestParam(required = false) Long minNet,
            @RequestParam(required = false) Long maxNet,
            @RequestParam(defaultValue = "created") String sort,
            @RequestParam(defaultValue = "desc") String dir,
            @RequestParam(defaultValue = "csv") String format) {
        Map<String, Object> result = settlements.search(status, q, from, to, minNet, maxNet, sort, dir, 0, 5000);
        @SuppressWarnings("unchecked")
        List<SettlementDto> rows = (List<SettlementDto>) result.get("content");
        String stamp = java.time.LocalDate.now().toString();
        if ("xlsx".equalsIgnoreCase(format) || "excel".equalsIgnoreCase(format)) {
            byte[] bytes = SettlementExport.toXlsx(rows);
            return org.springframework.http.ResponseEntity.ok()
                .header("Content-Disposition", "attachment; filename=settlements-" + stamp + ".xlsx")
                .header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                .body(bytes);
        }
        byte[] bytes = SettlementExport.toCsv(rows);
        return org.springframework.http.ResponseEntity.ok()
            .header("Content-Disposition", "attachment; filename=settlements-" + stamp + ".csv")
            .header("Content-Type", "text/csv; charset=utf-8")
            .body(bytes);
    }

    @GetMapping("/settlements/{id}")
    public SettlementDetailDto detail(@PathVariable Long id) {
        return settlements.detail(id);
    }

    @PutMapping("/settlements/{id}/approve")
    public SettlementDto approve(@PathVariable Long id) {
        SettlementDto dto = settlements.approve(id);
        audit.log("SETTLEMENT_APPROVED", "settlement", id, null);
        return dto;
    }

    @PutMapping("/settlements/{id}/hold")
    public SettlementDto hold(@PathVariable Long id, @RequestBody(required = false) Map<String, String> body) {
        SettlementDto dto = settlements.hold(id, body == null ? null : body.get("note"));
        audit.log("SETTLEMENT_HELD", "settlement", id, body == null ? null : body.get("note"));
        return dto;
    }

    /**
     * Record a manual payout transfer: reference, the rail it went over, and any
     * notes. Audited inside {@link SettlementService#markPaid} so the trail is
     * written in the same transaction as the payout.
     */
    @PutMapping("/settlements/{id}/mark-paid")
    public SettlementDto markPaid(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return settlements.markPaid(id, body.get("utr"), body.get("payoutMethod"), body.get("note"));
    }

    /** The payout rails the console offers, for the mark-paid dialog. */
    @GetMapping("/settlements/payout-methods")
    public List<PayoutMethodOption> payoutMethods() {
        return java.util.Arrays.stream(com.interviewace.settlement.domain.PayoutMethod.values())
            .map(m -> new PayoutMethodOption(m.name(), m.label()))
            .toList();
    }

    public record PayoutMethodOption(String code, String label) {}

    @PutMapping("/settlements/{id}/reject")
    public SettlementDto reject(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        boolean refund = body != null && Boolean.TRUE.equals(body.get("refund"));
        String note = body == null ? null : (String) body.get("note");
        SettlementDto dto = settlements.reject(id, refund, note);
        audit.log(refund ? "SETTLEMENT_REJECTED_REFUND" : "SETTLEMENT_REJECTED", "settlement", id, note);
        return dto;
    }

    @GetMapping("/finance/analytics")
    public FinanceAnalyticsDto analytics() {
        return settlements.analytics();
    }
}
