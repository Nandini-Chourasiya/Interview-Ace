import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Wizard } from "@/components/auth/Wizard";
import { Input, Textarea, Select } from "@/components/ui/Input";
import { ChipMultiSelect, ChipSingle } from "@/components/ui/ChipSelect";
import { EmailVerifyField } from "@/components/auth/EmailVerifyField";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { setRole as persistRole } from "@/hooks/useRole";
import { passwordErrors, PASSWORD_HINT } from "@/lib/password";

const BASE_SKILLS = ["JavaScript", "TypeScript", "Python", "Java", "Go", "Rust", "C++", "React", "Next.js", "Node.js", "Vue", "Svelte", "PostgreSQL", "MongoDB", "Redis", "AWS", "GCP", "Kubernetes", "Docker", "GraphQL", "REST", "System Design", "DSA", "Machine Learning", "NLP", "Computer Vision"];
const DOMAINS = ["Frontend", "Backend", "Full-stack", "Mobile", "DevOps", "ML/AI", "Data", "Systems", "Security"];
const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Bengali", "Marathi", "Kannada", "Spanish", "French", "Mandarin"];
const DEGREES = ["B.Tech", "B.E.", "BCA", "B.Sc", "B.Com", "BA", "M.Tech", "M.E.", "MCA", "M.Sc", "M.Com", "MA", "MBA", "PGDM", "PhD", "Diploma", "ITI", "Other"];
const EXP = ["Student", "Fresher (0–1 yr)", "1–3 yrs", "3–5 yrs", "5+ yrs"];

const MIN_SKILLS = 2;
const MAX_SKILLS = 12;
const MIN_DOMAINS = 2;
const MAX_DOMAINS = 4;
const MIN_AGE = 16;
const MAX_AGE = 80;
const MIN_GRAD_YEAR = 1950;
const maxGradYear = () => new Date().getFullYear() + 8;

// Field-level validators shared by the UI (min/max hints) and the step guards.
// Return an error string, or null when valid.
const validateDob = (value) => {
  // A native date input yields YYYY-MM-DD; reject anything else, impossible
  // calendar dates ("12/31/56789" → 56789-12-31), future dates, and ages
  // outside 16–80.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) return "Enter a valid date of birth";
  const y = +m[1], mo = +m[2], da = +m[3];
  const dt = new Date(y, mo - 1, da);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== da) {
    return "Enter a valid calendar date";
  }
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (dt > todayMidnight) return "Date of birth can't be in the future";
  let age = now.getFullYear() - y;
  if (now.getMonth() < mo - 1 || (now.getMonth() === mo - 1 && now.getDate() < da)) age--;
  if (age < MIN_AGE) return `You must be at least ${MIN_AGE} years old`;
  if (age > MAX_AGE) return `Age can't be more than ${MAX_AGE} years`;
  return null;
};

const validateGradYear = (value) => {
  const gy = String(value ?? "").trim();
  if (!/^\d{4}$/.test(gy)) return "Graduation year must be a 4-digit year";
  const n = Number(gy);
  if (n < MIN_GRAD_YEAR || n > maxGradYear()) {
    return `Graduation year must be between ${MIN_GRAD_YEAR} and ${maxGradYear()}`;
  }
  return null;
};

const validateCgpa = (raw) => {
  let v = String(raw ?? "").trim();
  const isPercent = v.endsWith("%");
  if (isPercent) v = v.slice(0, -1).trim();
  // Digits with at most one decimal point — no letters, symbols or extra dots.
  if (!/^\d+(\.\d+)?$/.test(v)) return "Enter a valid CGPA (0–10) or percentage (0–100)";
  const num = Number(v);
  if (Number.isNaN(num) || num < 0) return "CGPA / percentage can't be negative";
  if (isPercent || num > 10) {
    if (num > 100) return "Percentage can't be more than 100";
    return null; // valid percentage 0–100
  }
  return null; // valid CGPA 0–10
};

const validatePhone = (value) => {
  const p = String(value ?? "").trim();
  if (!p) return null; // optional
  if (!/^\d{10}$/.test(p)) return "Mobile number must be exactly 10 digits (numbers only)";
  return null;
};

// Bounds for the native date picker so the calendar itself steers users into
// the valid 16–80 window (manual typing is still validated in validateDob).
const dobMax = () => { const d = new Date(); d.setFullYear(d.getFullYear() - MIN_AGE); return d.toISOString().slice(0, 10); };
const dobMin = () => { const d = new Date(); d.setFullYear(d.getFullYear() - MAX_AGE); return d.toISOString().slice(0, 10); };

// ─── Avatar upload helper ─────────────────────────────────────────────────────
const AvatarUpload = ({ value, onChange }) => {
  const inputRef = useRef(null);
  return (
    <div className="flex flex-col gap-1.5">
      <label className="eyebrow text-ink-3">Avatar <span className="text-ink-4">(optional)</span></label>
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
      <p className="text-[11.5px] text-ink-3">JPG, PNG or WebP · Max 5 MB · Optional — we'll use your initials if you skip it</p>
    </div>
  );
};

// ─── Dropdown multi-select with an "Other" free-text option ───────────────────
// Selections come from a dropdown; choosing "Other" reveals a text input so the
// user can type their own entry. Custom entries are saved on the USER's own
// profile only — they are never added to the shared suggestion catalog.
const OTHER_OPTION = "__other__";
const DropdownMultiSelect = ({ label, value = [], onChange, options, min, max, hint, otherPlaceholder, maxLen = 80 }) => {
  const [showOther, setShowOther] = useState(false);
  const [otherVal, setOtherVal] = useState("");

  const remaining = options.filter((o) => !value.includes(o));
  const minMet = value.length >= min;

  const add = (v) => {
    if (!v || value.includes(v) || value.length >= max) return;
    onChange([...value, v]);
  };

  const addOther = () => {
    const trimmed = otherVal.trim().slice(0, maxLen);
    if (!trimmed) return;
    const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    // Reuse an existing option on a case-insensitive match to avoid duplicates.
    const existing = [...options, ...value].find((s) => s.toLowerCase() === normalized.toLowerCase());
    add(existing || normalized);
    setOtherVal("");
    setShowOther(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <label className="eyebrow text-ink-3">{label} <span className="text-danger">*</span></label>
        <span className={`eyebrow ${minMet ? "text-success" : "text-danger"}`}>
          {value.length}/{max} {!minMet && `· need ${min - value.length} more`}
        </span>
      </div>
      {hint && <p className="text-[12px] text-ink-3 -mt-1">{hint}</p>}

      {/* Selected entries as removable chips */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((v) => (
            <span key={v} className="pill inline-flex items-center gap-1.5 border border-ink bg-ink px-3 py-1.5 text-[12.5px] font-medium text-bg">
              {v}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== v))}
                aria-label={`Remove ${v}`}
                className="opacity-70 transition-opacity hover:opacity-100"
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}

      <Select
        value=""
        onChange={(e) => {
          const v = e.target.value;
          if (v === OTHER_OPTION) setShowOther(true);
          else if (v) add(v);
        }}
        disabled={value.length >= max}
        aria-label={label}
      >
        <option value="" disabled>
          {value.length >= max ? `Maximum ${max} selected — remove one to change` : "Select from the list…"}
        </option>
        {remaining.map((o) => <option key={o} value={o}>{o}</option>)}
        <option value={OTHER_OPTION}>Other (type your own)</option>
      </Select>

      {showOther && (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-bg-elevated px-3 py-2">
          <input
            type="text"
            autoFocus
            value={otherVal}
            onChange={(e) => setOtherVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOther(); } }}
            placeholder={otherPlaceholder}
            maxLength={maxLen}
            className="flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-4"
          />
          <button
            type="button"
            onClick={addOther}
            className="pill border border-ink bg-ink px-2.5 py-1 text-[11px] text-bg transition-colors hover:opacity-80"
          >
            + Add
          </button>
          <button
            type="button"
            onClick={() => { setShowOther(false); setOtherVal(""); }}
            className="text-[12px] text-ink-3 hover:text-ink transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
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
        <EmailVerifyField data={data} update={update} />
        <Input label="Password *" type="password" placeholder="••••••••" value={data.password || ""} onChange={(e) => update({ password: e.target.value })} hint={PASSWORD_HINT} />
      </>
    )}
    <Input label="Phone (optional)" placeholder="9876543210" inputMode="numeric" maxLength={10} value={data.phone || ""} onChange={(e) => update({ phone: e.target.value })} />
    <Input label="Date of birth *" type="date" min={dobMin()} max={dobMax()} value={data.dob || ""} onChange={(e) => update({ dob: e.target.value })} />
    <AvatarUpload
      value={data.avatarUrl}
      onChange={(v) => update(v)}
    />
  </div>
);

const Step2 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <Input label="College / institution *" placeholder="IIT Bombay" value={data.college || ""} onChange={(e) => update({ college: e.target.value })} />
    <Select label="Degree *" value={data.degree || ""} onChange={(e) => update({ degree: e.target.value })}>
      <option value="" disabled>Select your degree…</option>
      {DEGREES.map((d) => <option key={d} value={d}>{d}</option>)}
    </Select>
    {data.degree === "Other" && (
      <div className="lg:col-span-2">
        <Input label="Your degree *" placeholder="e.g. B.Des, B.Arch…" maxLength={60} value={data.degreeOther || ""} onChange={(e) => update({ degreeOther: e.target.value })} />
      </div>
    )}
    <Input label="Graduation year *" type="number" min={MIN_GRAD_YEAR} max={maxGradYear()} placeholder="2025" value={data.gradYear || ""} onChange={(e) => update({ gradYear: e.target.value })} />
    <Input label="CGPA / Percentage (optional)" placeholder="8.6 or 86%" value={data.cgpa || ""} onChange={(e) => update({ cgpa: e.target.value })} />
    <div className="lg:col-span-2"><ChipSingle label="Experience level *" options={EXP} value={data.experience} onChange={(v) => update({ experience: v })} /></div>
  </div>
);

const Step3 = ({ data, update }) => {
  const [skillPool, setSkillPool] = useState(BASE_SKILLS);

  // Load the shared skill catalog (seeded suggestions only — custom entries a
  // user types stay on their own profile and never enter this catalog).
  // Public endpoint — works before the new user has signed up. Falls back to
  // the built-in list on any error.
  useEffect(() => {
    let cancelled = false;
    api.get("/api/public/skills")
      .then((list) => {
        if (cancelled || !Array.isArray(list)) return;
        const seen = new Set(BASE_SKILLS.map((s) => s.toLowerCase()));
        const extra = list.filter((s) => s && !seen.has(String(s).toLowerCase()));
        if (extra.length) setSkillPool([...BASE_SKILLS, ...extra]);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <DropdownMultiSelect
        label="Skills you have"
        hint={`Select at least ${MIN_SKILLS} skills — interviews will be calibrated to these. Choose "Other" to add one that isn't listed.`}
        options={skillPool}
        value={data.skills || []}
        onChange={(v) => update({ skills: v })}
        min={MIN_SKILLS}
        max={MAX_SKILLS}
        otherPlaceholder="Type your skill and press Enter…"
        maxLen={80}
      />
      <DropdownMultiSelect
        label="Domains you're targeting"
        hint={`Pick ${MIN_DOMAINS}–${MAX_DOMAINS} domains. Choose "Other" to add your own.`}
        options={DOMAINS}
        value={data.domains || []}
        onChange={(v) => update({ domains: v })}
        min={MIN_DOMAINS}
        max={MAX_DOMAINS}
        otherPlaceholder="Type your domain and press Enter…"
        maxLen={40}
      />
      <ChipMultiSelect
        label="Languages you speak *"
        options={LANGUAGES}
        value={data.languages || []}
        onChange={(v) => update({ languages: v })}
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

// Resume, short bio and the profile-completeness preview live in ONE final step.
const Step5Resume = ({ data, update }) => (
  <div className="flex flex-col gap-8">
    <div className="flex flex-col gap-1.5">
      <label className="eyebrow text-ink-3">Resume <span className="text-danger">*</span></label>
      <FileDropzone file={data.resume} onChange={(f) => update({ resume: f })} />
    </div>

    <Textarea
      label="Short bio *"
      rows={4}
      placeholder="Tell us about yourself in 2–3 sentences. This shows up on your public profile."
      value={data.bio || ""}
      onChange={(e) => update({ bio: e.target.value })}
      hint={`${(data.bio || "").length} / 500`}
      maxLength={500}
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
  const checks = [d.name, d.city, d.email, d.dob, d.college, d.degree && (d.degree !== "Other" || d.degreeOther), d.gradYear, d.experience, (d.skills || []).length >= MIN_SKILLS, (d.domains || []).length >= MIN_DOMAINS, (d.languages || []).length >= 1, d.linkedin, d.resume, d.bio];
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
    else if (!d.emailVerified) errs.push("Verify your email with the 6-digit code we sent before continuing");
    errs.push(...passwordErrors(d.password));
  }
  // Date of birth: required, and must be a real, non-future date within 16–80.
  if (!d.dob) errs.push("Date of birth is required");
  else { const e = validateDob(d.dob); if (e) errs.push(e); }
  // Phone is optional; when present it must be exactly 10 digits.
  const phoneErr = validatePhone(d.phone);
  if (phoneErr) errs.push(phoneErr);
  // Avatar is optional — a default is generated from initials if skipped.
  return errs;
};

const validateStep2 = (d) => {
  const errs = [];
  if (!d.college?.trim()) errs.push("College / institution is required");
  if (!d.degree?.trim()) errs.push("Please select your degree");
  else if (d.degree === "Other" && !d.degreeOther?.trim()) errs.push("Please enter your degree");
  if (!d.gradYear) errs.push("Graduation year is required");
  else { const e = validateGradYear(d.gradYear); if (e) errs.push(e); }
  // CGPA / percentage is optional; validate the format/range when present.
  const cgpaErr = validateCgpa(d.cgpa);
  if (d.cgpa && String(d.cgpa).trim() && cgpaErr) errs.push(cgpaErr);
  if (!d.experience) errs.push("Please select your experience level");
  return errs;
};

const validateStep3 = (d) => {
  const errs = [];
  if (!d.skills || d.skills.length < MIN_SKILLS) errs.push(`Select at least ${MIN_SKILLS} skills (you've selected ${(d.skills || []).length})`);
  if (!d.domains || d.domains.length < MIN_DOMAINS) errs.push(`Select at least ${MIN_DOMAINS} domains you're targeting`);
  if (!d.languages || d.languages.length < 1) errs.push("Select at least one language");
  return errs;
};

const validateStep4 = (d) => {
  const errs = [];
  if (!d.linkedin?.trim()) errs.push("LinkedIn URL is required");
  else if (!d.linkedin.includes("linkedin.com")) errs.push("Enter a valid LinkedIn URL (e.g. https://linkedin.com/in/...)");
  return errs;
};

const validateStep5Resume = (d) => {
  const errs = [];
  if (!d.resume) errs.push("Please upload your resume");
  if (!d.bio?.trim()) errs.push("Short bio is required");
  else if (d.bio.trim().length < 30) errs.push("Bio should be at least 30 characters");
  return errs;
};

// ─── Steps config ─────────────────────────────────────────────────────────────
const STEPS = [
  { eyebrow: "01 · Basics", title: "Let's start with you.", subtitle: "Quick details so we can personalize everything.", component: Step1, validate: validateStep1 },
  { eyebrow: "02 · Education", title: "Where did you study?", subtitle: "Helps professionals tailor sessions to your background.", component: Step2, validate: validateStep2 },
  { eyebrow: "03 · Skills & domains", title: "What are you good at?", subtitle: "Pick honestly — interviews will be calibrated to these.", component: Step3, validate: validateStep3 },
  { eyebrow: "04 · Social profiles", title: "Show us where you live online.", subtitle: "We'll auto-pull your latest activity to suggest sessions.", component: Step4, validate: validateStep4 },
  { eyebrow: "05 · Resume & bio", title: "One last polish.", subtitle: "Your resume tailors every interview; your bio shows up everywhere.", component: Step5Resume, validate: validateStep5Resume },
];

export const DeveloperOnboarding = () => {
  const nav = useNavigate();
  const { user, signup, login, refreshMe } = useAuth();

  const handleComplete = async (data) => {
    // Already-authenticated users (e.g. first-time Google sign-in) skip signup;
    // step 1 of the wizard collects email + password only for new accounts.
    if (!user) {
      if (!data.email || !data.password) {
        throw new Error("Missing email/password — please complete step 1");
      }
      try {
        await signup({
          email: data.email,
          password: data.password,
          name: data.name || data.fullName || "Developer",
          role: "DEVELOPER",
        });
      } catch (e) {
        // The account may already exist because a previous submit was retried
        // after a cold-start timeout (the request reached the server and
        // created the account, but the response was lost). If these exact
        // credentials authenticate, it's the same person resuming — log them in
        // and finish onboarding. If they don't, the email genuinely belongs to
        // someone else: surface the duplicate error.
        if (e?.status === 409) {
          try {
            const r = await login(data.email, data.password);
            // Sign-in now requires an emailed OTP — the wizard can't collect
            // it here, so send the user to the login page instead.
            if (r?.otpRequired) {
              throw new Error("This email is already registered — sign in from the login page (we've emailed you a code).");
            }
          } catch (err) {
            throw err instanceof Error && err.message.includes("already registered")
              ? err : new Error("Email already registered");
          }
        } else {
          throw e;
        }
      }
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
      // Personal fields — now persisted on the developer profile.
      dateOfBirth: data.dob || undefined,
      phone: (data.phone && data.phone.trim()) ? data.phone.trim() : undefined,
      graduationYear: data.gradYear ? Number(data.gradYear) : undefined,
      cgpa: (data.cgpa && data.cgpa.trim()) ? data.cgpa.trim() : undefined,
    });

    // Optional uploads
    if (data.avatarFile) {
      try { await api.upload("/api/me/avatar", data.avatarFile); } catch {}
    }
    if (data.resume) {
      try { await api.upload("/api/me/resume", data.resume); } catch {}
    }

    // Refresh the cached profile so route guards see onboarding as complete.
    try { await refreshMe(); } catch {}

    nav("/dashboard/developer");
  };

  const initialData = user
    ? {
        authed: true,
        name: user.name || "",
        email: user.email || "",
        avatarUrl: user.avatarUrl || undefined,
        // Prefill persisted personal fields when a signed-in user re-enters onboarding.
        dob: user.developer?.dateOfBirth || "",
        phone: user.developer?.phone || "",
        gradYear: user.developer?.graduationYear ? String(user.developer.graduationYear) : "",
        cgpa: user.developer?.cgpa || "",
      }
    : {};

  return <Wizard steps={STEPS} role="Developer" initialData={initialData} onComplete={handleComplete} />;
};
