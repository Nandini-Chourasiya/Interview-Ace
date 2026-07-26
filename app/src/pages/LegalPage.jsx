import { Link, useLocation } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * Content format understood by the renderer below:
 *   **Text**        — a paragraph that both opens and closes with ** becomes an h2
 *   lead\n- a\n- b  — a lead line followed by bullet items
 *   anything else   — a body paragraph
 *
 * Sub-headings inside a numbered section are written as the lead line of their
 * list, so they render at body weight: the renderer has a single heading level
 * and adding another would mean new typography.
 *
 * The bottom legal nav is generated from Object.keys(PAGES) — removing a page
 * here removes its link everywhere on these pages automatically.
 */
const PAGES = {
  "/privacy": {
    title: "Privacy Policy",
    lastUpdated: "July 2026",
    content: `At InterviewAce ("we", "our", or "us"), we value your privacy and are committed to protecting your personal information. This Privacy Policy explains what information we collect, how we use it, when we share it, and the choices you have while using our platform.

By using InterviewAce, you agree to the practices described in this Privacy Policy.

**1. Information We Collect**

To provide and improve our services, we may collect the following information:

Account Information
- Full name
- Email address
- Profile information you choose to provide

Resume & Career Information

If you upload a resume, we may use it to personalise interview questions, generate interview reports, and recommend relevant interview experiences.

Interview Data

During interviews, we may collect:
- Your interview responses
- AI-generated feedback and reports
- Interview scores
- Session history
- Interview preferences

Professional Session Information

If you book a professional mock interview, we may collect booking details required to schedule and manage the session.

Usage Information

To improve the platform, we may collect technical information such as:
- Browser type
- Device information
- Pages visited
- Session duration
- Feature usage
- General performance analytics

Payment Information

Payments are securely processed through Razorpay. InterviewAce does not store your debit card, credit card, UPI PIN, CVV, or banking information.

**2. How We Use Your Information**

We use your information to:
- Create and manage your account
- Personalise interview experiences
- Generate AI interview reports
- Schedule and manage professional interview sessions
- Improve platform performance and user experience
- Provide customer support
- Detect abuse, fraud, or security issues
- Communicate important service updates

We do not sell your personal information.

**3. Sharing Your Information**

We only share information when necessary to operate the platform. Your information may be shared with:

Verified Professionals

If you book a professional mock interview, limited information required for conducting the session may be shared with the assigned interviewer.

Trusted Service Providers

We work with trusted third-party providers for services such as:
- Authentication
- Cloud hosting
- AI processing
- Payment processing
- Email delivery

These providers only receive the information necessary to perform their services.

Legal Requirements

We may disclose information if required by applicable law or to protect the safety, rights, or security of our users and platform.

**4. Data Security**

We take reasonable technical and organisational measures to protect your information against unauthorised access, loss, misuse, or disclosure.

While we work to keep your data secure, no online platform can guarantee absolute security.

**5. Data Retention**

We retain your information only for as long as necessary to provide our services, comply with legal obligations, resolve disputes, and improve the platform.

You may request deletion of your account and associated personal data by contacting us.

**6. Your Rights**

Depending on applicable laws, you may have the right to:
- Access your personal information
- Correct inaccurate information
- Request deletion of your account and data
- Withdraw consent where applicable

To make a request, contact us using the email address provided below.

**7. Cookies**

InterviewAce uses essential cookies and similar technologies to:
- Keep you signed in
- Remember your preferences
- Improve platform performance
- Maintain security

For more information, please refer to our Cookie Policy.

**8. Third-Party Services**

InterviewAce integrates with trusted third-party services to operate certain features, including authentication, payment processing, analytics, and AI-powered interview experiences.

Each provider processes information according to its own privacy practices.

**9. Children's Privacy**

InterviewAce is intended for students, developers, and professionals preparing for technical interviews.

It is not designed for children under the minimum age permitted by applicable law.

**10. Changes to This Policy**

We may update this Privacy Policy from time to time.

When significant changes are made, the updated version will be published on this page with a revised Last Updated date.

**11. Contact Us**

If you have any questions about this Privacy Policy or your personal information, you can contact us at:

Email: interviewacee@gmail.com`,
  },
  "/terms": {
    title: "Terms of Service",
    lastUpdated: "July 2026",
    content: `Welcome to InterviewAce ("we", "our", or "us"). These Terms of Service ("Terms") govern your access to and use of the InterviewAce platform, including our website, AI interview tools, professional interview sessions, and related services.

By creating an account or using InterviewAce, you agree to these Terms. If you do not agree, please do not use the platform.

**1. Eligibility**

You must be legally permitted to use online services in your jurisdiction.

By creating an account, you confirm that the information you provide is accurate and that you are responsible for maintaining the security of your account.

**2. Your Account**

You are responsible for:
- Keeping your login credentials secure
- Maintaining accurate account information
- All activity performed through your account

If you believe your account has been accessed without your permission, please contact us immediately at interviewacee@gmail.com.

**3. Acceptable Use**

InterviewAce is designed to help developers prepare for technical interviews.

When using the platform, you agree not to:
- Attempt to gain unauthorised access to any part of the platform
- Reverse engineer, copy, scrape, or exploit the platform or its content
- Upload malicious software or interfere with platform security
- Impersonate another user, mentor, or organisation
- Harass, abuse, threaten, or intimidate other users
- Use InterviewAce for unlawful or fraudulent activities
- Disrupt or attempt to disrupt the normal operation of the platform

We reserve the right to suspend or terminate accounts that violate these Terms.

**4. AI Interview Services**

InterviewAce provides AI-powered mock interviews to help users practise technical and behavioural interview skills. InterviewAce uses AI to generate interview questions, analyse responses, and provide personalised feedback.

AI-generated questions, evaluations, and reports are intended for educational and practice purposes only.

While we continuously improve our AI systems, AI-generated content may occasionally contain inaccuracies or incomplete information.

InterviewAce is intended as a practice platform and does not guarantee interview success, job offers, or employment outcomes.

**5. Professional Mock Interviews**

Users may choose to book mock interviews with verified professionals through the platform.

Professionals available on InterviewAce are reviewed before joining the platform. While we make reasonable efforts to verify their background and experience, InterviewAce does not endorse individual opinions, interview advice, or career guidance provided during professional sessions.

InterviewAce facilitates:
- Session scheduling
- Booking management
- Payment processing

Professionals conduct interviews independently.

InterviewAce is not responsible for:
- Hiring decisions
- Career advice provided by professionals
- Employment outcomes
- Individual opinions expressed during sessions

**6. Payments & Refunds**

Payments for professional sessions are securely processed through Razorpay.

InterviewAce does not store your debit card, credit card, or banking information.

Refund requests are reviewed according to our cancellation and refund policy and may depend on the circumstances of the booking.

**7. Intellectual Property**

Unless otherwise stated, InterviewAce owns all rights to the platform, including its:
- Branding
- Logo
- Design
- Source code
- User interface
- AI prompts
- Content created by InterviewAce

Your personal interview responses, uploaded resumes, and profile information remain yours.

By using InterviewAce, you grant us permission to process your submitted content solely for providing and improving our services.

**8. Privacy**

Your privacy is important to us.

Our collection and use of personal information are described in our Privacy Policy, which forms part of these Terms.

**9. Service Availability**

We strive to keep InterviewAce available and reliable.

However, we do not guarantee uninterrupted or error-free service.

The platform may occasionally be unavailable due to:
- Maintenance
- Security updates
- Technical issues
- Third-party service outages

**10. Limitation of Liability**

InterviewAce is provided on an "as is" and "as available" basis.

To the maximum extent permitted by applicable law, InterviewAce shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the platform.

Nothing in these Terms limits any rights that cannot legally be excluded under applicable law.

**11. Suspension or Termination**

We may suspend or terminate your account if:
- These Terms are violated
- Fraudulent or abusive activity is detected
- Continued access poses a security risk
- Required by law

You may stop using InterviewAce at any time.

**12. Changes to These Terms**

We may update these Terms from time to time to reflect improvements to the platform or changes in legal requirements.

When significant updates are made, the revised version will be published on this page with an updated Last Updated date.

Continued use of InterviewAce after the updated Terms become effective constitutes acceptance of the revised Terms.

**13. Contact Us**

If you have questions about these Terms, please contact us at:

Email: interviewacee@gmail.com`,
  },
  "/cookies": {
    title: "Cookie Policy",
    lastUpdated: "July 2026",
    content: `InterviewAce uses cookies and similar technologies to ensure the platform functions correctly, remembers your preferences, and helps us improve your experience.

By continuing to use InterviewAce, you agree to the use of cookies as described in this Cookie Policy.

**1. What Are Cookies?**

Cookies are small text files stored on your device when you visit a website. They help websites recognise your browser, remember your preferences, and improve overall functionality.

InterviewAce uses cookies only where necessary to provide a secure and reliable experience.

**2. How We Use Cookies**

We use cookies to:
- Keep you signed in securely
- Remember your theme and interface preferences
- Maintain your session while using the platform
- Improve performance and user experience
- Understand how users interact with InterviewAce so we can improve future features

We do not use cookies to sell your personal information.

**3. Types of Cookies We Use**

Essential Cookies

These cookies are required for the platform to function properly. They support:
- User authentication
- Session management
- Security
- Fraud prevention

Without these cookies, certain features of InterviewAce may not work correctly.

Preference Cookies

These cookies remember your personal settings, such as:
- Light or dark theme
- Language preferences
- Other interface customisations

This allows InterviewAce to provide a more personalised experience.

Analytics Cookies

Analytics cookies help us understand how the platform is used. For example, they may help us understand:
- Which features are used most often
- Which pages receive the most visits
- General performance trends
- Areas where users experience difficulties

Where possible, this information is collected in an aggregated or anonymised form and is used only to improve InterviewAce.

**4. Browser Storage**

In addition to cookies, InterviewAce may use browser storage technologies such as Local Storage to remember certain user preferences and improve your experience.

These technologies do not store sensitive payment information.

**5. Managing Cookies**

Most web browsers allow you to:
- View stored cookies
- Delete existing cookies
- Block future cookies
- Configure cookie preferences

Please note that disabling essential cookies may prevent some features of InterviewAce from functioning correctly, including authentication and session management.

**6. Third-Party Services**

Some third-party services integrated with InterviewAce, such as authentication, analytics, payment processing, or AI services, may use their own cookies or similar technologies.

These services operate according to their own privacy and cookie policies.

**7. Updates to This Policy**

We may update this Cookie Policy from time to time to reflect platform improvements, new features, or legal requirements.

When changes are made, the "Last Updated" date at the top of this page will be revised.

**8. Contact Us**

If you have any questions about this Cookie Policy or how InterviewAce uses cookies, please contact us at:

Email: interviewacee@gmail.com`,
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
