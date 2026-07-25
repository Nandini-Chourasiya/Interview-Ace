package com.interviewace.refund;

import com.interviewace.refund.dto.RefundDtos.RefundActionRequiredDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsUpdateDto;
import com.interviewace.security.CurrentUser;
import org.springframework.web.bind.annotation.*;

/**
 * A user's own refund surface: where their refunds are up to, and — only when an
 * automatic refund has actually failed — a destination to send one to.
 *
 * <p>Refunds normally return to the original payment method, so this form is not
 * part of onboarding, settings or checkout. The client asks
 * {@code GET /api/me/refunds} first and shows the form only when
 * {@code required} is true.
 *
 * <p>Reads are masked (the full account number is never returned here); to change
 * it the user re-enters the values. Only admins can reveal full details, via an
 * audited endpoint.
 */
@RestController
@RequestMapping("/api/me")
public class RefundDetailsController {

    private final RefundDetailsService service;
    private final RefundProcessingService refunds;

    public RefundDetailsController(RefundDetailsService service, RefundProcessingService refunds) {
        this.service = service;
        this.refunds = refunds;
    }

    /** This user's refunds and whether any of them needs their input right now. */
    @GetMapping("/refunds")
    public RefundActionRequiredDto myRefunds() {
        return refunds.myRefunds(CurrentUser.id());
    }

    @GetMapping("/refund-details")
    public RefundDetailsDto mine() {
        return service.myDetails(CurrentUser.id());
    }

    @PutMapping("/refund-details")
    public RefundDetailsDto update(@RequestBody RefundDetailsUpdateDto dto) {
        return service.updateMy(CurrentUser.id(), dto);
    }
}
