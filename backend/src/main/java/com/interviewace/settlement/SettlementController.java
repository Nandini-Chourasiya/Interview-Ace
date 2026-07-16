package com.interviewace.settlement;

import com.interviewace.security.CurrentUser;
import com.interviewace.settlement.dto.SettlementDto;
import com.interviewace.settlement.service.SettlementService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * The professional's own settlement history: gross/commission/net, status,
 * UTR and payment date. Contains no payout-destination details of anyone else.
 */
@RestController
@RequestMapping("/api/settlements")
public class SettlementController {

    private final SettlementService settlements;

    public SettlementController(SettlementService settlements) {
        this.settlements = settlements;
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('PROFESSIONAL')")
    public List<SettlementDto> mine() {
        return settlements.listForProfessional(CurrentUser.id());
    }
}
