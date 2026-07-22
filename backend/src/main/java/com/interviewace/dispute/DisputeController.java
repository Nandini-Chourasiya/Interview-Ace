package com.interviewace.dispute;

import com.interviewace.security.CurrentUser;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** A developer's or professional's own disputes: raise one, list yours. */
@RestController
@RequestMapping("/api/disputes")
public class DisputeController {

    private final DisputeService disputes;

    public DisputeController(DisputeService disputes) {
        this.disputes = disputes;
    }

    @PostMapping
    public DisputeDtos.Detail raise(@RequestBody DisputeDtos.RaiseRequest req) {
        return disputes.raise(CurrentUser.id(), req.sessionId(), req.reason());
    }

    @GetMapping("/mine")
    public List<DisputeDtos.Row> mine() {
        return disputes.mine(CurrentUser.id());
    }
}
