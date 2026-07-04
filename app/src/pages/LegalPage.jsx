import { Link, useLocation } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const PAGES = {
  "/privacy": {
    title: "Privacy Policy",
    lastUpdated: "June 1, 2026",
    content: `InterviewAce ("we", "our", "us") is committed to protecting your personal information. This Privacy Policy explains how we collect, use, and protect your data when you use our platform.

**Data We Collect**
- Account information: name, email address, and optional profile details you provide during onboarding.
- Interview session data: your responses to AI interview questions and reports generated.
- Usage data: pages visited, features used, and session metadata to improve the platform.
- Payment information: processed securely via Razorpay — we do not store card details.

**How We Use Your Data**
- To provide, personalize, and improve our services.
- To generate AI interview reports and match you with professionals.
- To send session reminders and product updates (you can opt out at any time).
- To prevent fraud and ensure platform security.

**Data Sharing**
We do not sell your data. We share data only with:
- Verified professionals when you book a session (limited to what's needed for the session).
- Service providers (hosting, payment processing) under data processing agreements.
- Law enforcement, if required by applicable law.

**Your Rights**
You may request access to, correction of, or deletion of your personal data at any time by emailing privacy@interviewace.in.

**Cookies**
We use essential cookies for authentication and preferences. You can control non-essential cookies in your browser settings.

**Contact**
Questions? Email us at privacy@interviewace.in or write to: InterviewAce, Bengaluru, Karnataka, India — 560001.`,
  },
  "/terms": {
    title: "Terms of Service",
    lastUpdated: "June 1, 2026",
    content: `By using InterviewAce, you agree to these Terms of Service. Please read them carefully.

**Acceptance**
By creating an account or using our platform, you accept these terms. If you disagree, do not use the platform.

**Your Account**
You are responsible for maintaining the security of your account. Do not share your password. Notify us immediately of any unauthorized use at security@interviewace.in.

**Permitted Use**
You may use InterviewAce for legitimate interview practice. You may not:
- Attempt to reverse-engineer or scrape the platform.
- Use the AI interview system to generate harmful content.
- Misrepresent yourself as a verified professional.
- Harass other users in stranger matching or community spaces.

**Professional Sessions**
Sessions between developers and professionals are independent transactions. InterviewAce facilitates payment via Razorpay but is not a party to the engagement. Refund requests are handled case-by-case — email support@interviewace.in.

**Intellectual Property**
Your interview responses and reports are yours. Platform content (design, code, prompts) belongs to InterviewAce.

**Limitation of Liability**
InterviewAce is provided "as is". We are not liable for any indirect, incidental, or consequential damages arising from use of the platform.

**Changes**
We may update these terms. We'll notify you via email for material changes. Continued use after changes constitutes acceptance.

**Contact**
Legal queries: legal@interviewace.in`,
  },
  "/cookies": {
    title: "Cookie Policy",
    lastUpdated: "June 1, 2026",
    content: `InterviewAce uses cookies and similar technologies to make the platform work and to improve your experience.

**Essential Cookies**
Required for authentication, session management, and security. Cannot be disabled.

**Preference Cookies**
Store your theme (light/dark) and other UI settings.

**Analytics Cookies**
Help us understand how the platform is used so we can improve it. These are anonymized and aggregated.

**Managing Cookies**
You can disable non-essential cookies in your browser settings at any time. Note that disabling essential cookies will break authentication.

Questions? Email privacy@interviewace.in.`,
  },
  "/disclosures": {
    title: "Disclosures",
    lastUpdated: "June 1, 2026",
    content: `**AI-Generated Content**
InterviewAce uses large language models (Google Gemini and Anthropic Claude) to generate interview questions, evaluate responses, and produce reports. AI output may contain inaccuracies. Reports are intended as practice feedback, not professional career advice.

**Professional Verification**
Professionals on the platform have been verified via LinkedIn profile review and a paid bench test. Verification does not constitute an endorsement of any individual's advice or opinions.

**Payment Processing**
Payments are processed by Razorpay. InterviewAce does not store card or bank account details. Razorpay's terms and privacy policy apply to payment processing.

**Affiliate Disclosure**
InterviewAce does not currently participate in affiliate programs.

**Contact**
disclosures@interviewace.in`,
  },
};

export const LegalPage = () => {
  const location = useLocation();
  const page = PAGES[location.pathname] || PAGES["/privacy"];

  return (
    <main className="min-h-screen bg-bg text-ink">
      <header className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/"><Logo size="lg" /></Link>
        <ThemeToggle />
      </header>

      <article className="mx-auto max-w-[800px] px-6 py-12 lg:px-10 lg:py-20">
        <p className="eyebrow text-ink-3 mb-4">Legal</p>
        <h1 className="display-xl text-[44px] leading-[0.98] lg:text-[64px]">{page.title}</h1>
        <p className="mt-4 eyebrow text-ink-4">Last updated: {page.lastUpdated}</p>

        <div className="mt-12 space-y-6 text-[16px] leading-[1.7] text-ink-2">
          {page.content.split("\n\n").map((para, i) => {
            if (para.startsWith("**") && para.endsWith("**")) {
              return (
                <h2 key={i} className="display text-[22px] text-ink mt-8">
                  {para.replace(/\*\*/g, "")}
                </h2>
              );
            }
            if (para.includes("\n- ")) {
              const [heading, ...items] = para.split("\n- ");
              return (
                <div key={i}>
                  {heading && <p className="mb-3">{heading}</p>}
                  <ul className="space-y-2 pl-4">
                    {items.map((item, j) => (
                      <li key={j} className="flex items-start gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-3" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            }
            return <p key={i}>{para.replace(/\*\*/g, "")}</p>;
          })}
        </div>

        <div className="mt-16 pt-8 border-t border-line flex flex-wrap gap-4">
          {Object.keys(PAGES).map((path) => (
            <Link
              key={path}
              to={path}
              className={`eyebrow transition-colors ${location.pathname === path ? "text-ink" : "text-ink-3 hover:text-ink"}`}
            >
              {PAGES[path].title}
            </Link>
          ))}
        </div>

        <div className="mt-8">
          <Link to="/" className="eyebrow text-ink-3 hover:text-ink transition-colors">← Back to InterviewAce</Link>
        </div>
      </article>
    </main>
  );
};
