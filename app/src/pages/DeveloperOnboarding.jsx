import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Wizard } from "@/components/auth/Wizard";
import { Input, Textarea } from "@/components/ui/Input";
import { ChipMultiSelect, ChipSingle, Chip } from "@/components/ui/ChipSelect";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { setRole as persistRole } from "@/hooks/useRole";

const BASE_SKILLS = ["JavaScript", "TypeScript", "Python", "Java", "Go", "Rust", "C++", "React", "Next.js", "Node.js", "Vue", "Svelte", "PostgreSQL", "MongoDB", "Redis", "AWS", "GCP", "Kubernetes", "Docker", "GraphQL", "REST", "System Design", "DSA", "Machine Learning", "NLP", "Computer Vision"];
const DOMAINS = ["Frontend", "Backend", "Full-stack", "Mobile", "DevOps", "ML/AI", "Data", "Systems", "Security"];
const TIMESLOTS = ["Weekdays · Morning", "Weekdays · Afternoon", "Weekdays · Evening", "Weekends · Morning", "Weekends · Afternoon", "Weekends · Evening"];
const QUALIFICATIONS = ["High school", "Diploma", "B.Tech / B.E.", "B.Sc / BCA", "M.Tech / M.E.", "M.Sc / MCA", "MBA", "PhD", "Self-taught"];
const EXP = ["Student", "Fresher (0–1 yr)", "1–3 yrs", "3–5 yrs", "5+ yrs"];

// ─── Avatar upload helper ─────────────────────────────────────────────────────
const AvatarUpload = ({ value, onChange }) => {
  const inputRef = useRef(null);
  return (
    <div className="flex flex-col gap-1.5">
      <label className="eyebrow text-ink-3">Avatar <span className="text-danger">*</span></label>
      <div className="flex items-center gap-4">
        {value ? (
          <img src={value} alt="Avatar" className="h-16 w-16 rounded-full object-cover border border-line" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-bg-tinted text-ink-2">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const url = URL.createObjectURL(file);
            onChange({ avatarFile: file, avatarUrl: url });
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="pill flex h-10 items-center gap-2 border border-line px-4 text-[13px] hover:border-ink-3 transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          {value ? "Change photo" : "Upload photo"}
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange({ avatarFile: null, avatarUrl: null })}
            className="text-[12px] text-ink-3 hover:text-danger transition-colors"
          >
            Remove
          </button>
        )}
      </div>
      <p className="text-[11.5px] text-ink-3">JPG, PNG or WebP · Max 5 MB · Will be shown on your profile</p>
    </div>
  );
};

// ─── Skills with manual add ───────────────────────────────────────────────────
const SkillsSelect = ({ value = [], onChange, skillPool, onAddCustomSkill }) => {
  const [inputVal, setInputVal] = useState("");

  const handleAdd = () => {
    const trimmed = inputVal.trim();
    if (!trimmed) return;
    // Normalize: title-case first letter
    const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    if (!skillPool.includes(normalized)) {
      onAddCustomSkill(normalized);
    }
    if (!value.includes(normalized)) {
      onChange([...value, normalized]);
    }
    setInputVal("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); handleAdd(); }
  };

  const toggle = (skill) => {
    if (value.includes(skill)) onChange(value.filter((s) => s !== skill));
    else if (value.length < 12) onChange([...value, skill]);
  };

  const minMet = value.length >= 5;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <label className="eyebrow text-ink-3">
          Skills you have <span className="text-danger">*</span>
        </label>
        <span className={`eyebrow ${minMet ? "text-success" : "text-danger"}`}>
          {value.length}/12 {!minMet && `· need ${5 - value.length} more`}
        </span>
      </div>

      {/* Hint */}
      <p className="text-[12px] text-ink-3 -mt-1">
        Select at least 5 skills. Interviews will be calibrated to these.
      </p>

      {/* Chip grid */}
      <div className="flex flex-wrap gap-2">
        {skillPool.map((skill) => (
          <Chip
            key={skill}
            active={value.includes(skill)}
            onClick={() => toggle(skill)}
          >
            {skill}
          </Chip>
        ))}
      </div>

      {/* Manual add */}
      <div className="flex items-center gap-2 rounded-xl border border-line bg-bg-elevated px-3 py-2">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-ink-3">
          <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
        </svg>
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a skill not listed above and press Enter…"
          className="flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-4"
        />
        {inputVal.trim() && (
          <button
            type="button"
            onClick={handleAdd}
            className="pill border border-ink bg-ink px-2.5 py-1 text-[11px] text-bg transition-colors hover:opacity-80"
          >
            + Add
          </button>
        )}
      </div>
    </div>
  );
};

// ─── Step components ──────────────────────────────────────────────────────────
const Step1 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <Input label="Full name *" placeholder="Arjun Mehta" value={data.name || ""} onChange={(e) => update({ name: e.target.value })} />
    <Input label="City *" placeholder="Bengaluru" value={data.city || ""} onChange={(e) => update({ city: e.target.value })} />
    {!data.authed && (
      <>
        <Input label="Email *" type="email" placeholder="arjun@example.com" value={data.email || ""} onChange={(e) => update({ email: e.target.value })} />
        <Input label="Password * (min 8 chars)" type="password" placeholder="••••••••" value={data.password || ""} onChange={(e) => update({ password: e.target.value })} />
      </>
    )}
    <Input label="Phone (optional)" placeholder="+91 ..." value={data.phone || ""} onChange={(e) => update({ phone: e.target.value })} />
    <Input label="Date of birth *" type="date" value={data.dob || ""} onChange={(e) => update({ dob: e.target.value })} />
    <AvatarUpload
      value={data.avatarUrl}
      onChange={(v) => update(v)}
    />
  </div>
);

const Step2 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <div className="lg:col-span-2"><ChipSingle label="Highest qualification *" options={QUALIFICATIONS} value={data.qualification} onChange={(v) => update({ qualification: v })} /></div>
    <Input label="College / institution *" placeholder="IIT Bombay" value={data.college || ""} onChange={(e) => update({ college: e.target.value })} />
    <Input label="Degree *" placeholder="B.Tech CSE" value={data.degree || ""} onChange={(e) => update({ degree: e.target.value })} />
    <Input label="Graduation year *" type="number" placeholder="2025" value={data.gradYear || ""} onChange={(e) => update({ gradYear: e.target.value })} />
    <Input label="CGPA / Percentage (optional)" placeholder="8.6 / 86%" value={data.cgpa || ""} onChange={(e) => update({ cgpa: e.target.value })} />
    <div className="lg:col-span-2"><ChipSingle label="Experience level *" options={EXP} value={data.experience} onChange={(v) => update({ experience: v })} /></div>
  </div>
);

const Step3 = ({ data, update }) => {
  const [skillPool, setSkillPool] = useState(BASE_SKILLS);

  const handleAddCustomSkill = (skill) => {
    setSkillPool((prev) => [...prev, skill]);
  };

  return (
    <div className="flex flex-col gap-8">
      <SkillsSelect
        value={data.skills || []}
        onChange={(v) => update({ skills: v })}
        skillPool={skillPool}
        onAddCustomSkill={handleAddCustomSkill}
      />
      <ChipMultiSelect
        label="Domains you're targeting *"
        options={DOMAINS}
        value={data.domains || []}
        onChange={(v) => update({ domains: v })}
        max={4}
        hint="Pick up to 4 domains"
      />
    </div>
  );
};

const Step4 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <div className="lg:col-span-2">
      <Input
        label="LinkedIn URL *"
        placeholder="https://linkedin.com/in/..."
        value={data.linkedin || ""}
        onChange={(e) => update({ linkedin: e.target.value })}
        hint="Required — we verify your identity via LinkedIn"
      />
    </div>
    <Input label="GitHub URL (optional)" placeholder="https://github.com/..." value={data.github || ""} onChange={(e) => update({ github: e.target.value })} />
    <Input label="LeetCode URL (optional)" placeholder="https://leetcode.com/u/..." value={data.leetcode || ""} onChange={(e) => update({ leetcode: e.target.value })} />
    <Input label="Portfolio URL (optional)" placeholder="https://..." value={data.portfolio || ""} onChange={(e) => update({ portfolio: e.target.value })} />
  </div>
);

const Step5 = ({ data, update }) => (
  <div className="flex flex-col gap-8">
    <ChipMultiSelect
      label="When can you practice? *"
      options={TIMESLOTS}
      value={data.timeslots || []}
      onChange={(v) => update({ timeslots: v })}
      hint="Pick at least one slot"
    />
    <Textarea
      label="Career goals *"
      rows={5}
      placeholder="What role and company are you targeting? What's your timeline?"
      value={data.goals || ""}
      onChange={(e) => update({ goals: e.target.value })}
      hint={`${(data.goals || "").length} / 500`}
      maxLength={500}
    />
  </div>
);

const Step6 = ({ data, update }) => (
  <FileDropzone file={data.resume} onChange={(f) => update({ resume: f })} />
);

const Step7 = ({ data, update }) => (
  <div className="flex flex-col gap-8">
    <Textarea
      label="Short bio *"
      rows={4}
      placeholder="Tell us about yourself in 2–3 sentences. This shows up on your public profile."
      value={data.bio || ""}
      onChange={(e) => update({ bio: e.target.value })}
      hint={`${(data.bio || "").length} / 500`}
      maxLength={500}
    />
    <ChipMultiSelect
      label="Languages you speak *"
      options={["English", "Hindi", "Tamil", "Telugu", "Bengali", "Marathi", "Kannada", "Spanish", "French", "Mandarin"]}
      value={data.languages || []}
      onChange={(v) => update({ languages: v })}
    />

    <div className="rounded-2xl border border-line bg-bg-tinted/50 p-6">
      <div className="flex items-center justify-between">
        <p className="eyebrow text-ink-3">Profile preview</p>
        <span className="eyebrow text-success">{computeCompleteness(data)}% complete</span>
      </div>
      <div className="mt-4 flex items-start gap-4">
        {data.avatarUrl ? (
          <img src={data.avatarUrl} alt="Avatar" className="h-14 w-14 rounded-full object-cover border border-line shrink-0" />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-lime text-[13px] font-mono">
            {(data.name || "AR").split(" ").map((s) => s[0]).slice(0, 2).join("")}
          </div>
        )}
        <div>
          <p className="display text-[20px] text-ink">{data.name || "Your name"}</p>
          <p className="mt-0.5 text-[13px] text-ink-3">{data.experience || "Experience"} · {data.city || "City"}</p>
          <p className="mt-3 max-w-[420px] text-[13px] leading-[1.5] text-ink-2">{data.bio || "Your bio will appear here…"}</p>
        </div>
      </div>
    </div>
  </div>
);

const computeCompleteness = (d) => {
  const checks = [d.name, d.city, d.email, d.dob, d.avatarUrl, d.qualification, d.college, d.degree, d.gradYear, d.experience, (d.skills || []).length >= 5, (d.domains || []).length >= 1, d.linkedin, (d.timeslots || []).length >= 1, d.goals, d.resume, d.bio, (d.languages || []).length >= 1];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
};

// ─── Validation functions ─────────────────────────────────────────────────────
const validateStep1 = (d) => {
  const errs = [];
  if (!d.name?.trim()) errs.push("Full name is required");
  if (!d.city?.trim()) errs.push("City is required");
  if (!d.authed) {
    if (!d.email?.trim()) errs.push("Email is required");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errs.push("Enter a valid email address");
    if (!d.password) errs.push("Password is required");
    else if (d.password.length < 8) errs.push("Password must be at least 8 characters");
  }
  if (!d.dob) errs.push("Date of birth is required");
  if (!d.avatarUrl) errs.push("Please upload a profile photo");
  return errs;
};

const validateStep2 = (d) => {
  const errs = [];
  if (!d.qualification) errs.push("Please select your highest qualification");
  if (!d.college?.trim()) errs.push("College / institution is required");
  if (!d.degree?.trim()) errs.push("Degree is required");
  if (!d.gradYear) errs.push("Graduation year is required");
  if (!d.experience) errs.push("Please select your experience level");
  return errs;
};

const validateStep3 = (d) => {
  const errs = [];
  if (!d.skills || d.skills.length < 5) errs.push(`Select at least 5 skills (you've selected ${(d.skills || []).length})`);
  if (!d.domains || d.domains.length < 1) errs.push("Select at least 1 domain you're targeting");
  return errs;
};

const validateStep4 = (d) => {
  const errs = [];
  if (!d.linkedin?.trim()) errs.push("LinkedIn URL is required");
  else if (!d.linkedin.includes("linkedin.com")) errs.push("Enter a valid LinkedIn URL (e.g. https://linkedin.com/in/...)");
  return errs;
};

const validateStep5 = (d) => {
  const errs = [];
  if (!d.timeslots || d.timeslots.length < 1) errs.push("Select at least one practice time slot");
  if (!d.goals?.trim()) errs.push("Career goals is required");
  return errs;
};

const validateStep6 = (d) => {
  const errs = [];
  if (!d.resume) errs.push("Please upload your resume");
  return errs;
};

const validateStep7 = (d) => {
  const errs = [];
  if (!d.bio?.trim()) errs.push("Short bio is required");
  else if (d.bio.trim().length < 30) errs.push("Bio should be at least 30 characters");
  if (!d.languages || d.languages.length < 1) errs.push("Select at least one language");
  return errs;
};

// ─── Steps config ─────────────────────────────────────────────────────────────
const STEPS = [
  { eyebrow: "01 · Basics", title: "Let's start with you.", subtitle: "Quick details so we can personalize everything.", component: Step1, validate: validateStep1 },
  { eyebrow: "02 · Education", title: "Where did you study?", subtitle: "Helps professionals tailor sessions to your background.", component: Step2, validate: validateStep2 },
  { eyebrow: "03 · Skills & domains", title: "What are you good at?", subtitle: "Pick honestly — interviews will be calibrated to these.", component: Step3, validate: validateStep3 },
  { eyebrow: "04 · Social profiles", title: "Show us where you live online.", subtitle: "We'll auto-pull your latest activity to suggest sessions.", component: Step4, validate: validateStep4 },
  { eyebrow: "05 · Availability", title: "When do you practice?", subtitle: "And what are you trying to achieve?", component: Step5, validate: validateStep5 },
  { eyebrow: "06 · Resume", title: "Upload your resume.", subtitle: "AI will read it and tailor every interview to your background.", component: Step6, validate: validateStep6 },
  { eyebrow: "07 · Final", title: "One last polish.", subtitle: "Your bio shows up everywhere. Make it sound like you.", component: Step7, validate: validateStep7 },
];

export const DeveloperOnboarding = () => {
  const nav = useNavigate();
  const { user, signup, refreshMe } = useAuth();

  const handleComplete = async (data) => {
    // Already-authenticated users (e.g. first-time Google sign-in) skip signup;
    // step 1 of the wizard collects email + password only for new accounts.
    if (!user) {
      if (!data.email || !data.password) {
        throw new Error("Missing email/password — please complete step 1");
      }
      await signup({
        email: data.email,
        password: data.password,
        name: data.name || data.fullName || "Developer",
        role: "DEVELOPER",
      });
    }
    persistRole("developer");

    // Then push profile fields to /api/me/profile
    const skillsArr = Array.isArray(data.skills) ? data.skills : Array.from(data.skills || []);
    const langsArr = Array.isArray(data.languages) ? data.languages : Array.from(data.languages || []);
    await api.put("/api/me/profile", {
      name: data.name || data.fullName || undefined,
      headline: data.headline || data.targetRole || undefined,
      bio: data.bio || undefined,
      targetRole: data.targetRole || undefined,
      currentLevel: data.experience || data.currentLevel || undefined,
      domain: Array.isArray(data.domains) ? data.domains[0] : data.domain,
      linkedinUrl: data.linkedin || undefined,
      githubUrl: data.github || undefined,
      portfolioUrl: data.portfolio || data.site || undefined,
      skills: skillsArr.length ? skillsArr : undefined,
      languages: langsArr.length ? langsArr : undefined,
    });

    // Optional uploads
    if (data.avatarFile) {
      try { await api.upload("/api/me/avatar", data.avatarFile); } catch {}
    }
    if (data.resumeFile) {
      try { await api.upload("/api/me/resume", data.resumeFile); } catch {}
    }

    // Trigger verification email on first onboarding completion
    try { await api.post("/api/auth/send-verification"); } catch {}

    // Refresh the cached profile so route guards see onboarding as complete.
    try { await refreshMe(); } catch {}

    nav("/dashboard/developer");
  };

  const initialData = user
    ? { authed: true, name: user.name || "", email: user.email || "", avatarUrl: user.avatarUrl || undefined }
    : {};

  return <Wizard steps={STEPS} role="Developer" initialData={initialData} onComplete={handleComplete} />;
};
