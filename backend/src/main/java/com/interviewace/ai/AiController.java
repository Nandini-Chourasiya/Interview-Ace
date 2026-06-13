package com.interviewace.ai;

import com.interviewace.ai.dto.*;
import com.interviewace.ai.service.AiInterviewerService;
import com.interviewace.ai.service.AiReportService;
import com.interviewace.common.ApiException;
import com.interviewace.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ai/sessions")
@PreAuthorize("hasRole('DEVELOPER')")
public class AiController {

    private final AiInterviewerService interviewer;
    private final AiReportService reportService;
    private final AiReportRepository reports;

    public AiController(AiInterviewerService interviewer,
                        AiReportService reportService,
                        AiReportRepository reports) {
        this.interviewer = interviewer;
        this.reportService = reportService;
        this.reports = reports;
    }

    /** Start a new AI interview. */
    @PostMapping
    public ResponseEntity<AiTurnResponse> start(@Valid @RequestBody StartAiSessionRequest req) {
        Long uid = CurrentUser.id();
        return ResponseEntity.ok(interviewer.start(uid, req));
    }

    /** Submit answer to current question; returns next question or finished=true. */
    @PostMapping("/{id}/answers")
    public ResponseEntity<AiTurnResponse> answer(@PathVariable("id") Long id,
                                                 @Valid @RequestBody AnswerRequest req) {
        Long uid = CurrentUser.id();
        return ResponseEntity.ok(interviewer.answer(uid, id, req));
    }

    /** End session and generate (or fetch existing) report. */
    @PostMapping("/{id}/end")
    public ResponseEntity<AiReportResponse> end(@PathVariable("id") Long id) {
        Long uid = CurrentUser.id();
        return ResponseEntity.ok(interviewer.end(uid, id));
    }

    /** Fetch full session detail including transcript. */
    @GetMapping("/{id}")
    public ResponseEntity<AiSessionDetail> detail(@PathVariable("id") Long id) {
        return ResponseEntity.ok(interviewer.detail(CurrentUser.id(), id));
    }

    /** Fetch the generated report. 404 if not yet generated. */
    @GetMapping("/{id}/report")
    public ResponseEntity<AiReportResponse> report(@PathVariable("id") Long id) {
        // ownership check via detail() side effect; here we keep it simple:
        var session = interviewer.detail(CurrentUser.id(), id);
        if (!session.hasReport()) {
            throw ApiException.notFound("Report");
        }
        return ResponseEntity.ok(reportService.toResponse(reports.findById(id).orElseThrow()));
    }

    /** My past AI interviews. */
    @GetMapping
    public ResponseEntity<Page<SessionSummary>> history(@RequestParam(defaultValue = "0") int page,
                                                        @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(interviewer.history(CurrentUser.id(), page, size));
    }
}
