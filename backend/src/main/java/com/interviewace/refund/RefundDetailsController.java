package com.interviewace.refund;

import com.interviewace.refund.dto.RefundDtos.RefundDetailsDto;
import com.interviewace.refund.dto.RefundDtos.RefundDetailsUpdateDto;
import com.interviewace.security.CurrentUser;
import org.springframework.web.bind.annotation.*;

/**
 * A user configures their own refund destination. Reads are masked (the full
 * account number is never returned here); to change it the user re-enters the
 * values. Only admins can reveal full details, via an audited endpoint.
 */
@RestController
@RequestMapping("/api/me/refund-details")
public class RefundDetailsController {

    private final RefundDetailsService service;

    public RefundDetailsController(RefundDetailsService service) {
        this.service = service;
    }

    @GetMapping
    public RefundDetailsDto mine() {
        return service.myDetails(CurrentUser.id());
    }

    @PutMapping
    public RefundDetailsDto update(@RequestBody RefundDetailsUpdateDto dto) {
        return service.updateMy(CurrentUser.id(), dto);
    }
}
