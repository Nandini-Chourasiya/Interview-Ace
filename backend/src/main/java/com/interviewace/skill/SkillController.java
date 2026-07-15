package com.interviewace.skill;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Public skill suggestions. Lives under /api/public so the onboarding wizard
 * can load the pool before the new user has authenticated (they sign up on the
 * final step).
 */
@RestController
@RequestMapping("/api/public/skills")
public class SkillController {

    private final SkillService skills;

    public SkillController(SkillService skills) {
        this.skills = skills;
    }

    @GetMapping
    public List<String> list() {
        return skills.allNames();
    }
}
