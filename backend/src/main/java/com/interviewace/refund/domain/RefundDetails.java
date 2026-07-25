package com.interviewace.refund.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

/**
 * A user's preferred refund destination. The bank account number is stored
 * ENCRYPTED (AES-GCM) in {@code bankAccountNumberEnc}; a plaintext last-4 is
 * kept only for masked display. Everything else is masked on read for admins
 * and revealed only via an audited admin action.
 */
@Entity
@Table(name = "refund_details")
public class RefundDetails {

    /** ORIGINAL = refund to the original payment method; else UPI or BANK. */
    public enum Method { ORIGINAL, UPI, BANK }

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Method method = Method.ORIGINAL;

    @Column(name = "upi_id", length = 120)
    private String upiId;

    @Column(name = "bank_account_holder", length = 140)
    private String bankAccountHolder;

    @Column(name = "bank_account_number_enc", length = 600)
    private String bankAccountNumberEnc;

    @Column(name = "bank_account_last4", length = 8)
    private String bankAccountLast4;

    @Column(name = "bank_ifsc", length = 20)
    private String bankIfsc;

    @Column(name = "bank_name", length = 120)
    private String bankName;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public RefundDetails() {}
    public RefundDetails(Long userId) { this.userId = userId; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Method getMethod() { return method; }
    public void setMethod(Method method) { this.method = method; }
    public String getUpiId() { return upiId; }
    public void setUpiId(String upiId) { this.upiId = upiId; }
    public String getBankAccountHolder() { return bankAccountHolder; }
    public void setBankAccountHolder(String v) { this.bankAccountHolder = v; }
    public String getBankAccountNumberEnc() { return bankAccountNumberEnc; }
    public void setBankAccountNumberEnc(String v) { this.bankAccountNumberEnc = v; }
    public String getBankAccountLast4() { return bankAccountLast4; }
    public void setBankAccountLast4(String v) { this.bankAccountLast4 = v; }
    public String getBankIfsc() { return bankIfsc; }
    public void setBankIfsc(String v) { this.bankIfsc = v; }
    public String getBankName() { return bankName; }
    public void setBankName(String v) { this.bankName = v; }
    public Instant getUpdatedAt() { return updatedAt; }
}
