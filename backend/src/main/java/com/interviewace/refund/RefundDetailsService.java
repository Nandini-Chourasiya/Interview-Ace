package com.interviewace.refund;

import com.interviewace.audit.AuditService;
import com.interviewace.common.ApiException;
import com.interviewace.common.crypto.CryptoService;
import com.interviewace.refund.domain.RefundDetails;
import com.interviewace.refund.domain.RefundDetails.Method;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsRevealDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsUpdateDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Manages a user's refund destination. Sensitive values are encrypted at rest
 * (bank account number) and masked on read; full values are exposed only via
 * {@link #adminReveal(Long)}, which records an audit entry. A user's own view is
 * also masked (they re-enter to change) — security over convenience.
 */
@Service
@Transactional
public class RefundDetailsService {

    private final RefundDetailsRepository repo;
    private final CryptoService crypto;
    private final AuditService audit;
    private final RefundProcessingService refundProcessing;

    public RefundDetailsService(RefundDetailsRepository repo, CryptoService crypto, AuditService audit,
                                RefundProcessingService refundProcessing) {
        this.repo = repo;
        this.crypto = crypto;
        this.audit = audit;
        this.refundProcessing = refundProcessing;
    }

    @Transactional(readOnly = true)
    public RefundDetailsDto myDetails(Long userId) {
        return repo.findById(userId).map(this::toMasked).orElseGet(RefundDetailsService::empty);
    }

    /** Admin masked view (no sensitive values). Safe to embed in payment details. */
    @Transactional(readOnly = true)
    public RefundDetailsDto adminMasked(Long userId) {
        return repo.findById(userId).map(this::toMasked).orElseGet(RefundDetailsService::empty);
    }

    /** Admin reveal of full details — AUDITED. Admin-only (enforced at the controller). */
    public RefundDetailsRevealDto adminReveal(Long userId) {
        RefundDetails rd = repo.findById(userId).orElse(null);
        audit.log("REFUND_DETAILS_VIEWED", "user", userId,
            "Admin revealed refund destination details");
        if (rd == null) return new RefundDetailsRevealDto("ORIGINAL", null, null, null, null, null);
        return new RefundDetailsRevealDto(rd.getMethod().name(), rd.getUpiId(),
            rd.getBankAccountHolder(), crypto.decrypt(rd.getBankAccountNumberEnc()),
            rd.getBankIfsc(), rd.getBankName());
    }

    public RefundDetailsDto updateMy(Long userId, RefundDetailsUpdateDto dto) {
        Method m = parseMethod(dto.method());
        RefundDetails rd = repo.findById(userId).orElseGet(() -> new RefundDetails(userId));
        rd.setMethod(m);

        if (m == Method.UPI) {
            String upi = trimToNull(dto.upiId());
            if (upi == null || !upi.matches("[\\w.\\-]{2,}@[\\w.\\-]{2,}"))
                throw ApiException.badRequest("Enter a valid UPI ID (e.g. name@bank)");
            rd.setUpiId(upi);
            clearBank(rd);
        } else if (m == Method.BANK) {
            String holder = trimToNull(dto.bankAccountHolder());
            String acct = dto.bankAccountNumber() == null ? null : dto.bankAccountNumber().replaceAll("\\s", "");
            String ifsc = dto.bankIfsc() == null ? null : dto.bankIfsc().trim().toUpperCase();
            if (holder == null) throw ApiException.badRequest("Account holder name is required");
            if (acct == null || !acct.matches("\\d{6,20}")) throw ApiException.badRequest("Enter a valid account number");
            if (ifsc == null || !ifsc.matches("[A-Z]{4}0[A-Z0-9]{6}")) throw ApiException.badRequest("Enter a valid IFSC code");
            rd.setBankAccountHolder(holder);
            rd.setBankAccountNumberEnc(crypto.encrypt(acct));
            rd.setBankAccountLast4(acct.substring(Math.max(0, acct.length() - 4)));
            rd.setBankIfsc(ifsc);
            rd.setBankName(trimToNull(dto.bankName()));
            rd.setUpiId(null);
        } else { // ORIGINAL — clear stored destinations
            rd.setUpiId(null);
            clearBank(rd);
        }
        repo.save(rd);
        // A refund stuck on "waiting for the candidate" becomes actionable the
        // moment a usable destination exists — no admin polling required.
        if (m != Method.ORIGINAL) {
            refundProcessing.onCandidateRefundDetailsSubmitted(userId);
        }
        return toMasked(rd);
    }

    /* ─────────────── helpers ─────────────── */

    private RefundDetailsDto toMasked(RefundDetails rd) {
        boolean configured = rd.getMethod() != Method.ORIGINAL
            && (rd.getUpiId() != null || rd.getBankAccountLast4() != null);
        return new RefundDetailsDto(rd.getMethod().name(), configured,
            maskUpi(rd.getUpiId()), rd.getBankAccountHolder(),
            maskAccount(rd.getBankAccountLast4()), rd.getBankIfsc(), rd.getBankName(), rd.getUpdatedAt());
    }

    private static RefundDetailsDto empty() {
        return new RefundDetailsDto("ORIGINAL", false, null, null, null, null, null, null);
    }

    private static Method parseMethod(String s) {
        if (s == null) return Method.ORIGINAL;
        try { return Method.valueOf(s.trim().toUpperCase()); }
        catch (IllegalArgumentException e) { throw ApiException.badRequest("Invalid refund method"); }
    }

    private static void clearBank(RefundDetails rd) {
        rd.setBankAccountHolder(null);
        rd.setBankAccountNumberEnc(null);
        rd.setBankAccountLast4(null);
        rd.setBankIfsc(null);
        rd.setBankName(null);
    }

    private static String maskAccount(String last4) {
        return last4 == null ? null : "••••••" + last4;
    }

    private static String maskUpi(String upi) {
        if (upi == null) return null;
        int at = upi.indexOf('@');
        if (at <= 0) return "••••";
        String local = upi.substring(0, at);
        String shown = local.length() <= 2 ? local.substring(0, 1) : local.substring(0, 2);
        return shown + "••••" + upi.substring(at);
    }

    private static String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
