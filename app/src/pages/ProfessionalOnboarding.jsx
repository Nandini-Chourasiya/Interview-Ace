import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Wizard } from "@/components/auth/Wizard";
import { Input, Textarea } from "@/components/ui/Input";
import { ChipMultiSelect, ChipSingle, Chip } from "@/components/ui/ChipSelect";
import { EmailVerifyField } from "@/components/auth/EmailVerifyField";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { setRole as persistRole } from "@/hooks/useRole";
import { passwordErrors, PASSWORD_HINT } from "@/lib/password";

const BASE_SKILLS = ["JavaScript", "TypeScript", "Python", "Java", "Go", "Rust", "C++", "React", "Next.js", "Node.js", "PostgreSQL", "Redis", "AWS", "Kubernetes", "System Design", "Distributed", "ML", "NLP"];
const BASE_DOMAINS = ["Frontend", "Backend", "Full-stack", "Mobile", "DevOps", "ML/AI", "Data", "Systems", "Product", "Design", "HR"];
const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Bengali", "Marathi", "Kannada"];
const DURATIONS = ["30 min", "45 min", "60 min"];
const EXP = ["1–3 yrs", "3–5 yrs", "5–8 yrs", "8–12 yrs", "12+ yrs"];

// Employment proofs accepted by the verification system (any ONE is required).
const PROOF_TYPES = [
  { value: "COMPANY_ID", label: "Company ID card" },
  { value: "OFFER_LETTER", label: "Offer letter" },
  { value: "EXPERIENCE_LETTER", label: "Experience letter" },
  { value: "RELIEVING_LETTER", label: "Relieving letter" },
  { value: "SALARY_SLIP", label: "Salary slip" },
  { value: "OFFICIAL_EMAIL", label: "Official email proof" },
];

// Current month in the YYYY-MM format <input type="month"> uses (local time).
const CURRENT_MONTH = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
})();


// ─── Profile photo upload helper ─────────────────────────────────────────────
const PhotoUpload = ({ value, onChange }) => {
  const inputRef = useRef(null);
  return (
    <div className="flex flex-col gap-1.5 lg:col-span-2">
      <label className="eyebrow text-ink-3">Profile photo <span className="text-danger">*</span></label>
      <div className="flex items-center gap-4">
        {value ? (
          <img src={value} alt="Profile photo" className="h-16 w-16 rounded-full object-cover border border-line" />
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
            onChange({ photoFile: file, photoUrl: url });
          }}
        />
        <div className="flex flex-col gap-1.5">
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
              onClick={() => onChange({ photoFile: null, photoUrl: null })}
              className="text-[12px] text-ink-3 hover:text-danger transition-colors text-left"
            >
              Remove
            </button>
          )}
        </div>
        <p className="text-[12px] text-ink-3">Required · Shown on your public profile.</p>
      </div>
    </div>
  );
};

// ─── Chip pool with manual add (used for skills and domains) ─────────────────
const SkillsSelect = ({ value = [], onChange, skillPool, onAddCustomSkill, label = "Your strongest skills", min = 5, max = 10, sublabel, placeholder = "Type a skill not listed above and press Enter…", maxLen = 80 }) => {
  const [inputVal, setInputVal] = useState("");

  const handleAdd = () => {
    const trimmed = inputVal.trim().slice(0, maxLen);
    if (!trimmed) return;
    const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    const existing = skillPool.find((s) => s.toLowerCase() === normalized.toLowerCase());
    const finalName = existing || normalized;
    if (!existing) onAddCustomSkill(normalized);
    if (!value.includes(finalName) && (!max || value.length < max)) onChange([...value, finalName]);
    setInputVal("");
  };

  const toggle = (skill) => {
    if (value.includes(skill)) onChange(value.filter((s) => s !== skill));
    else if (!max || value.length < max) onChange([...value, skill]);
  };

  const minMet = value.length >= min;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <label className="eyebrow text-ink-3">{label} <span className="text-danger">*</span></label>
        <span className={`eyebrow ${minMet ? "text-success" : "text-danger"}`}>
          {value.length}/{max} {!minMet && `· need ${min - value.length} more`}
        </span>
      </div>
      <p className="text-[12px] text-ink-3 -mt-1">{sublabel || `Pick at least ${min} skills you'd genuinely interview someone on.`}</p>
      <div className="flex flex-wrap gap-2">
        {skillPool.map((skill) => (
          <Chip key={skill} active={value.includes(skill)} onClick={() => toggle(skill)}>
            {skill}
          </Chip>
        ))}
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-bg-elevated px-3 py-2">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-ink-3">
          <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
        </svg>
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAdd(); } }}
          placeholder={placeholder}
          maxLength={maxLen}
          className="flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-4"
        />
        {inputVal.trim() && (
          <button type="button" onClick={handleAdd} className="pill border border-ink bg-ink px-2.5 py-1 text-[11px] text-bg transition-colors hover:opacity-80">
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
    <Input label="Full name *" placeholder="Priya Raman" value={data.name || ""} onChange={(e) => update({ name: e.target.value })} />
    <Input label="Headline *" placeholder="Staff SWE · System Design lead" value={data.headline || ""} onChange={(e) => update({ headline: e.target.value })} />
    {!data.authed && (
      <>
        <EmailVerifyField data={data} update={update} />
        <Input label="Password *" type="password" placeholder="••••••••" value={data.password || ""} onChange={(e) => update({ password: e.target.value })} hint={PASSWORD_HINT} />
      </>
    )}
    <Input label="City *" placeholder="Bengaluru" value={data.city || ""} onChange={(e) => update({ city: e.target.value })} />
    <PhotoUpload value={data.photoUrl} onChange={(v) => update(v)} />
  </div>
);

const Step2 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <Input label="Current company *" placeholder="Stripe" value={data.company || ""} onChange={(e) => update({ company: e.target.value })} />
    <Input label="Current designation *" placeholder="Staff Software Engineer" value={data.designation || ""} onChange={(e) => update({ designation: e.target.value })} />
    <Input label="Started at company *" type="month" max={CURRENT_MONTH} value={data.companyStart || ""} onChange={(e) => update({ companyStart: e.target.value })} hint="Pick the month and year you joined — future dates aren't allowed." />
    <div className="lg:col-span-2"><ChipSingle label="Total experience *" options={EXP} value={data.experience} onChange={(v) => update({ experience: v })} /></div>
    <Textarea className="lg:col-span-2" label="Previous companies (optional)" rows={4} placeholder="Datadog (2019–2022), Square (2017–2019)…" value={data.prevCompanies || ""} onChange={(e) => update({ prevCompanies: e.target.value })} />
  </div>
);

const Step3 = ({ data, update }) => {
  const [skillPool, setSkillPool] = useState(BASE_SKILLS);
  const [domainPool, setDomainPool] = useState(BASE_DOMAINS);

  // Load the shared, persistent skill/domain catalogs so custom entries added
  // by earlier users appear as suggestions. Public endpoints — work before the
  // new user has signed up. Falls back to the built-in lists on any error.
  useEffect(() => {
    let cancelled = false;
    const merge = (base, list) => {
      const seen = new Set(base.map((s) => s.toLowerCase()));
      const extra = (list || []).filter((s) => s && !seen.has(String(s).toLowerCase()));
      return extra.length ? [...base, ...extra] : base;
    };
    api.get("/api/public/skills")
      .then((list) => { if (!cancelled && Array.isArray(list)) setSkillPool(merge(BASE_SKILLS, list)); })
      .catch(() => {});
    api.get("/api/public/domains")
      .then((list) => { if (!cancelled && Array.isArray(list)) setDomainPool(merge(BASE_DOMAINS, list)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <SkillsSelect
        label="Your strongest skills"
        value={data.skills || []}
        onChange={(v) => update({ skills: v })}
        skillPool={skillPool}
        onAddCustomSkill={(s) => setSkillPool((p) => (p.includes(s) ? p : [...p, s]))}
        min={2}
        max={15}
      />
      <SkillsSelect
        label="Domains you'll interview in"
        sublabel="Pick 2–4 domains. Don't see yours? Add it below — it stays on your profile only."
        placeholder="Type a domain not listed above and press Enter…"
        value={data.domains || []}
        onChange={(v) => update({ domains: v })}
        skillPool={domainPool}
        onAddCustomSkill={(s) => setDomainPool((p) => (p.includes(s) ? p : [...p, s]))}
        min={2}
        max={4}
        maxLen={40}
      />
    </div>
  );
};

const Step4 = ({ data, update }) => (
  <div className="flex flex-col gap-8">
    <ChipMultiSelect label="Session durations you'll offer *" options={DURATIONS} value={data.durations || []} onChange={(v) => update({ durations: v })} />
    <ChipMultiSelect label="Languages you can interview in *" options={LANGUAGES} value={data.languages || []} onChange={(v) => update({ languages: v })} />
  </div>
);

const Step5 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <Input label="Hourly rate (INR) *" type="number" placeholder="1500" value={data.rate || ""} onChange={(e) => update({ rate: e.target.value })} hint="Most pros charge ₹800–₹3000/hr." />
    <Input label="Max sessions per week *" type="number" placeholder="10" value={data.maxPerWeek || ""} onChange={(e) => update({ maxPerWeek: e.target.value })} />
  </div>
);

const Step6 = ({ data, update }) => (
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <div className="lg:col-span-2">
      <Input
        label="LinkedIn URL *"
        placeholder="https://linkedin.com/in/..."
        value={data.linkedin || ""}
        onChange={(e) => update({ linkedin: e.target.value })}
        hint="Required — used for identity and employer verification"
      />
    </div>
    <Input label="GitHub URL (optional)" placeholder="https://github.com/..." value={data.github || ""} onChange={(e) => update({ github: e.target.value })} />
    <Input label="Personal site (optional)" placeholder="https://..." value={data.site || ""} onChange={(e) => update({ site: e.target.value })} />
    <div className="lg:col-span-2">
      <FileDropzone
        label="Resume *"
        accept=".pdf,image/*"
        file={data.resumeFile || null}
        onChange={(f) => update({ resumeFile: f })}
        title="Drop your resume here"
        subtitle="PDF or image, max 10MB · Reviewed by an admin, visible only to you and admins"
      />
    </div>
    <div className="lg:col-span-2 flex flex-col gap-4">
      <ChipSingle
        label="Employment proof type *"
        options={PROOF_TYPES}
        value={data.proofType}
        onChange={(v) => update({ proofType: v })}
      />
      <FileDropzone
        label="Employment proof *"
        accept=".pdf,image/*"
        file={data.proofFile || null}
        onChange={(f) => update({ proofFile: f })}
        title="Drop your employment proof here"
        subtitle="Any one proof of current employment · PDF or image, max 10MB · Salary figures may be redacted"
      />
    </div>
    <div className="lg:col-span-2 rounded-2xl border border-line bg-bg-tinted/40 p-5">
      <p className="eyebrow text-warning">VERIFICATION</p>
      <p className="mt-2 text-[14px] text-ink-2">After you submit, our team manually verifies your LinkedIn, current employer, and your documents. ~60% of applicants pass. We'll email you within 3 business days.</p>
    </div>
  </div>
);

const Step7 = ({ data, update }) => (
  <div className="flex flex-col gap-6">
    <Textarea label="About you *" rows={6} placeholder="Tell candidates what they'll get from a session with you. Be specific. (200–500 chars)" value={data.bio || ""} onChange={(e) => update({ bio: e.target.value })} hint={`${(data.bio || "").length} / 500`} maxLength={500} />
  </div>
);

const Step8 = ({ data, update }) => (
  <div className="flex flex-col gap-6">
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Input label="Bank account holder name *" placeholder="As per PAN" value={data.payoutName || ""} onChange={(e) => update({ payoutName: e.target.value })} />
      <Input label="PAN number *" placeholder="ABCDE1234F" value={data.pan || ""} onChange={(e) => update({ pan: e.target.value })} />
      <Input label="Account number *" type="text" inputMode="numeric" placeholder="9–19 digits" maxLength={19} value={data.accountNum || ""} onChange={(e) => update({ accountNum: e.target.value.replace(/\D/g, "").slice(0, 19) })} hint="Numbers only, 9–19 digits." />
      <Input label="IFSC code *" placeholder="HDFC0001234" value={data.ifsc || ""} onChange={(e) => update({ ifsc: e.target.value })} />
      <div className="lg:col-span-2">
        <Input label="UPI ID (optional — used instead of the bank account when set)" placeholder="you@upi" value={data.upi || ""} onChange={(e) => update({ upi: e.target.value })} hint="Payout details are verified by an admin before any settlement is paid out." />
      </div>
    </div>
    <div className="rounded-2xl border border-line bg-bg-tinted/50 p-5">
      <p className="eyebrow text-ink-3">Profile preview</p>
      <div className="mt-4 flex items-start gap-4">
        {data.photoUrl ? (
          <img src={data.photoUrl} alt="Profile" className="h-14 w-14 rounded-full object-cover border border-line shrink-0" />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-navy text-[13px] font-mono text-white">
            {(data.name || "PR").split(" ").map((s) => s[0]).slice(0, 2).join("")}
          </div>
        )}
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <p className="display text-[20px] text-ink">{data.name || "Your name"}</p>
            <span className="eyebrow rounded-full bg-bg-tinted px-2 py-0.5 text-warning">PENDING VERIFICATION</span>
          </div>
          <p className="mt-0.5 text-[13px] text-ink-3">{data.headline || data.designation || "Headline"} · {data.company || "Company"}</p>
          <p className="mt-2 eyebrow text-ink-3">{data.rate ? `₹${data.rate} / hour` : "₹—/hour"} · {(data.durations || []).length} durations · {(data.languages || []).length} languages</p>
        </div>
      </div>
    </div>
    <p className="text-[13px] text-ink-3">By submitting, you agree to InterviewAce&rsquo;s Professional Partner Terms and the Razorpay payout policy.</p>
  </div>
);

// ─── Validation functions ─────────────────────────────────────────────────────
const validateStep1 = (d) => {
  const errs = [];
  if (!d.name?.trim()) errs.push("Full name is required");
  if (!d.headline?.trim()) errs.push("Headline is required");
  if (!d.authed) {
    if (!d.email?.trim()) errs.push("Email is required");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errs.push("Enter a valid email address");
    else if (!d.emailVerified) errs.push("Verify your email with the 6-digit code we sent before continuing");
    errs.push(...passwordErrors(d.password));
  }
  if (!d.city?.trim()) errs.push("City is required");
  if (!d.photoUrl) errs.push("Please upload a profile photo");
  return errs;
};

const validateStep2 = (d) => {
  const errs = [];
  if (!d.company?.trim()) errs.push("Current company is required");
  if (!d.designation?.trim()) errs.push("Current designation is required");
  if (!d.companyStart?.trim()) errs.push("Company start date is required");
  else if (!/^\d{4}-\d{2}$/.test(d.companyStart)) errs.push("Pick the company start month from the calendar");
  else if (d.companyStart > CURRENT_MONTH) errs.push("Company start date can't be in the future");
  if (!d.experience) errs.push("Please select your total experience");
  return errs;
};

const validateStep3 = (d) => {
  const errs = [];
  if (!d.skills || d.skills.length < 2) errs.push(`Select at least 2 skills (you've selected ${(d.skills || []).length})`);
  if (!d.domains || d.domains.length < 2) errs.push(`Select at least 2 domains you'll interview in (you've selected ${(d.domains || []).length})`);
  return errs;
};

const validateStep4 = (d) => {
  const errs = [];
  if (!d.durations || d.durations.length < 1) errs.push("Select at least one session duration");
  if (!d.languages || d.languages.length < 1) errs.push("Select at least one language");
  return errs;
};

const validateStep5 = (d) => {
  const errs = [];
  if (!d.rate || Number(d.rate) <= 0) errs.push("Hourly rate is required");
  if (!d.maxPerWeek || Number(d.maxPerWeek) <= 0) errs.push("Max sessions per week is required");
  return errs;
};

const validateStep6 = (d) => {
  const errs = [];
  if (!d.linkedin?.trim()) errs.push("LinkedIn URL is required");
  else if (!d.linkedin.includes("linkedin.com")) errs.push("Enter a valid LinkedIn URL (e.g. https://linkedin.com/in/...)");
  if (!d.resumeFile) errs.push("Please upload your resume");
  if (!d.proofType) errs.push("Select which employment proof you're uploading");
  if (!d.proofFile) errs.push("Please upload an employment verification document");
  return errs;
};

const validateStep7 = (d) => {
  const errs = [];
  if (!d.bio?.trim()) errs.push("About you is required");
  else if (d.bio.trim().length < 50) errs.push("Bio should be at least 50 characters — be specific about what you offer");
  return errs;
};

const validateStep8 = (d) => {
  const errs = [];
  if (!d.payoutName?.trim()) errs.push("Account holder name is required");
  if (!d.pan?.trim()) errs.push("PAN number is required");
  else if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(d.pan.toUpperCase())) errs.push("Enter a valid PAN number (e.g. ABCDE1234F)");
  // Mirror the backend's UpdateProfileRequest patterns so submission can't 400.
  const acct = (d.accountNum || "").replace(/\s+/g, "");
  if (!acct) errs.push("Account number is required");
  else if (!/^\d{9,19}$/.test(acct)) errs.push("Account number must be 9–19 digits (numbers only)");
  if (!d.ifsc?.trim()) errs.push("IFSC code is required");
  else if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(d.ifsc.trim())) errs.push("Enter a valid IFSC code (e.g. HDFC0001234)");
  return errs;
};

// ─── Steps config ─────────────────────────────────────────────────────────────
const STEPS = [
  { eyebrow: "01 · Identity", title: "Who are you?", subtitle: "The basics. This is what developers see when they find you.", component: Step1, validate: validateStep1 },
  { eyebrow: "02 · Experience", title: "Where have you worked?", subtitle: "We verify current employer manually. Be precise.", component: Step2, validate: validateStep2 },
  { eyebrow: "03 · Skills", title: "What do you interview on?", subtitle: "Pick skills you'd actually catch a candidate faking.", component: Step3, validate: validateStep3 },
  { eyebrow: "04 · Format", title: "How will you run sessions?", subtitle: "Session durations and languages.", component: Step4, validate: validateStep4 },
  { eyebrow: "05 · Pricing", title: "What's your bench?", subtitle: "Set your rate and your weekly session cap.", component: Step5, validate: validateStep5 },
  { eyebrow: "06 · Verification", title: "Prove you're real.", subtitle: "We check LinkedIn, employer, and a paid bench test before activation.", component: Step6, validate: validateStep6 },
  { eyebrow: "07 · Bio", title: "Why should they pick you?", subtitle: "Specifics beat superlatives. What do you actually do better?", component: Step7, validate: validateStep7 },
  { eyebrow: "08 · Payout", title: "Where do payouts go?", subtitle: "Razorpay deposits earnings within 48 hours of session completion.", component: Step8, validate: validateStep8 },
];

export const ProfessionalOnboarding = () => {
  const nav = useNavigate();
  const { user, signup, login, refreshMe } = useAuth();

  const handleComplete = async (data) => {
    // Already-authenticated users (e.g. first-time Google sign-in) skip signup.
    if (!user) {
      if (!data.email || !data.password) throw new Error("Missing email/password in step 1");
      try {
        await signup({
          email: data.email,
          password: data.password,
          name: data.name || data.fullName || "Professional",
          role: "PROFESSIONAL",
        });
      } catch (e) {
        // A prior submit retried after a cold-start timeout may have already
        // created this account. If these exact credentials authenticate, it's
        // the same person resuming — log them in and finish. Otherwise the
        // email genuinely belongs to someone else: surface the error.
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
    persistRole("professional");

    const skillsArr = Array.isArray(data.skills) ? data.skills : Array.from(data.skills || []);
    const langsArr = Array.isArray(data.languages) ? data.languages : Array.from(data.languages || []);
    const hourlyRatePaise = data.rate ? Math.round(Number(data.rate) * 100) : undefined;
    // The experience step stores a range string ("5–8 yrs") — persist its
    // lower bound as the numeric years of experience.
    const expYears = data.experience ? parseInt(String(data.experience), 10) : undefined;
    await api.put("/api/me/profile", {
      name: data.name || data.fullName || undefined,
      headline: data.headline || data.designation || undefined,
      bio: data.bio || undefined,
      company: data.company || undefined,
      domain: Array.isArray(data.domains) ? data.domains[0] : data.domain,
      experienceYears: Number.isFinite(expYears) ? expYears : undefined,
      hourlyRatePaise,
      available: data.available ?? true,
      linkedinUrl: data.linkedin || undefined,
      githubUrl: data.github || undefined,
      portfolioUrl: data.site || undefined,
      skills: skillsArr.length ? skillsArr : undefined,
      languages: langsArr.length ? langsArr : undefined,
      // Every selected domain — persisted on the professional's own profile as
      // their bookable focus areas (custom ones never enter the shared catalog).
      domains: Array.isArray(data.domains) && data.domains.length ? data.domains : undefined,
      // Payout destination (step 8) — persisted for admin-verified manual settlements.
      accountHolderName: data.payoutName || undefined,
      bankAccountNumber: (data.accountNum || "").replace(/\s+/g, "") || undefined,
      bankIfsc: (data.ifsc || "").trim().toUpperCase() || undefined,
      upiId: (data.upi && data.upi.trim()) || undefined,
      preferredPayoutMethod: data.upi && data.upi.trim() ? "UPI" : "BANK",
      // Marks the wizard as finished — only now does the profile become
      // visible in the admin directory.
      onboardingCompleted: true,
    });

    if (data.photoFile || data.avatarFile) {
      try { await api.upload("/api/me/avatar", data.photoFile || data.avatarFile); } catch {}
    }

    // Upload the verification documents from step 6 and submit for review so
    // the admin sees the profile with its resume + employment proof attached.
    // Best-effort: a failed step never strands the new account — but we DO warn
    // the professional (instead of silently swallowing) so they know their docs
    // didn't attach and must be re-uploaded from the dashboard's verification
    // card, rather than assuming they're already under review.
    try {
      if (data.resumeFile) {
        await api.upload("/api/verification/documents", data.resumeFile, "file", { type: "RESUME" });
      }
      if (data.proofFile) {
        await api.upload("/api/verification/documents", data.proofFile, "file", { type: data.proofType || "OTHER" });
      }
      await api.post("/api/verification/submit");
    } catch (e) {
      toast.error(
        (e?.message || "We couldn't submit your verification documents.")
        + " Your profile was saved — please re-upload your resume and employment proof from your dashboard's verification card."
      );
    }

    // Refresh the cached profile so route guards see onboarding as complete.
    try { await refreshMe(); } catch {}

    nav("/dashboard/professional");
  };

  const initialData = user
    ? { authed: true, name: user.name || "", email: user.email || "", photoUrl: user.avatarUrl || undefined }
    : {};

  return <Wizard steps={STEPS} role="Professional" initialData={initialData} onComplete={handleComplete} />;
};
