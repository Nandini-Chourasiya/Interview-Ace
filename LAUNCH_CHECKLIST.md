# Launch Checklist

Launch blockers identified during the pre-launch architecture and Go/No-Go reviews.
One entry per blocker. A blocker is only **CLOSED** once it has been verified in
production — implementation alone is not sufficient.

| ID | Blocker | Status |
|----|---------|--------|
| BLK-01 | Production boots with email silently disabled | ✅ Implementation complete — ⏳ pending production verification |
| BLK-02 | Free tier sleeps, and scheduled work sleeps with it | ✅ Implementation complete — ⏳ pending deployment |
| BLK-03 | Candidate résumés served from a public bucket | ✅ Implementation complete — ⛔ blocked by operational verification |
| BLK-04 | Emails dispatched before the transaction commits | ✅ Implementation complete — ⏳ pending deployment |
| BLK-05 | TURN relay unconfirmed | ⚠️ Diagnostics implemented — ⛔ blocked by procurement |

---

## BLK-01 — Production mail configuration guard

**STATUS: IMPLEMENTATION COMPLETE**
**STATUS: PENDING PRODUCTION VERIFICATION**

### Root cause

`SmtpMailer` is registered only when `spring.mail.host` is set:

```java
@Primary @ConditionalOnProperty(prefix = "spring.mail", name = "host")
public class SmtpMailer implements Mailer
```

`LoggingMailer` is an unconditional `@Component` and is therefore the fallback.
With no host configured, it becomes the only `Mailer` bean and every message is
written to the log instead of being sent. `SPRING_MAIL_HOST` was absent from
`render.yaml` entirely, so production ran in exactly this state.

`ProdConfigValidator` already existed to fail the boot closed for subsystems that
degrade to a mock mode — it covered Razorpay but not mail.

The failure was invisible from outside the process: the application started
normally and `/actuator/health/liveness` reported healthy while registration
codes, password resets, booking confirmations and refund notices were discarded.

A second, narrower path had the same effect: a **blank** `spring.mail.host` still
satisfies `@ConditionalOnProperty`, so `SmtpMailer` loads and then fails on every
send inside its own catch block, which swallows by design.

### Implementation

Extended `ProdConfigValidator` (prod profile only) to:

- **fail the boot** when `spring.mail.host` is missing *or blank*
- **warn, but not fail**, when `spring.mail.username` is blank — legitimate for a
  relay that authenticates by IP, wrong for every hosted SMTP provider

Ordering places the mail check after the Razorpay checks so hard failures group
together and warnings follow.

No escape-hatch flag was added. `AiProperties` has an `allow-mock` opt-out, but
Razorpay — the closest analogue in criticality — has none, and mail belongs with
Razorpay. Rolling back means reverting the change, not toggling a flag that
would re-enable silent discard.

### Files modified

| File | Change |
|------|--------|
| `backend/src/main/java/com/interviewace/common/config/ProdConfigValidator.java` | Added the mail guard. No constructor change — uses the `Environment` already injected. |
| `backend/render.yaml` | Added `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` with the boot requirement documented inline. |
| `backend/src/test/java/com/interviewace/common/config/ProdConfigValidatorTest.java` | New. |

Deliberately **not** touched: `Mailer`, `SmtpMailer`, `LoggingMailer`, any sending
service, `EmailTemplates`, `application.yml`, `application-prod.yml`. The mail
implementation was correct; the defect was a missing guard.

### Tests added

`ProdConfigValidatorTest` — 7 cases, no Spring context, ~0.2s:

- missing host → throws, message names `SPRING_MAIL_HOST`
- blank host → throws
- valid host → boots
- missing username → boots with a warning
- Razorpay guard still fires
- webhook-secret guard still fires
- payments reported before mail when both are misconfigured

The last three exist so this change cannot silently weaken the guards that were
already in place. Full suite: 93 passing (86 before, +7).

### Deployment prerequisites

> **Set the SMTP variables in the Render dashboard BEFORE deploying.**
> Deploying first produces a boot loop — that is the guard working as intended.

| Variable | Required | Notes |
|----------|----------|-------|
| `SPRING_MAIL_HOST` | Yes | Boot fails without it |
| `SPRING_MAIL_PORT` | Defaulted to `587` in `render.yaml` | |
| `SPRING_MAIL_USERNAME` | Practically yes | Omit only for an IP-authenticated relay |
| `SPRING_MAIL_PASSWORD` | With username | |

Verified boot output when correctly configured:

```
INFO c.i.c.config.ProdConfigValidator - Prod configuration validated: payments live, ...
INFO c.i.InterviewAceApplication - Started InterviewAceApplication in N seconds
```

And when `SPRING_MAIL_HOST` is absent:

```
ERROR o.s.boot.SpringApplication - Application run failed
Caused by: java.lang.IllegalStateException: FATAL: SPRING_MAIL_HOST is not set. ...
    at com.interviewace.common.config.ProdConfigValidator.afterPropertiesSet
```

Tomcat never binds, so the health check never passes and the instance cannot
enter the load balancer.

### Production verification steps

Use a real external mailbox. **Check spam on every item** — until SPF/DKIM/DMARC
are published, spam placement is expected and does not fail this blocker.

| # | Flow | How | Expected |
|---|------|-----|----------|
| 1 | Registration OTP | Sign up with a fresh external address | 6-digit code, subject `Your InterviewAce verification code`, 10 min |
| 2 | Login OTP | Sign in via the OTP path | Subject `Your InterviewAce sign-in code`, single use |
| 3 | Forgot password | Request a reset; also request one for a non-existent address | Reset link valid 30 min. The non-existent address gets **nothing** — deliberate anti-enumeration |
| 4 | Email verification | Trigger from Settings on an **unverified** account | 24-hour confirmation link |
| 5 | Booking confirmation | Complete a real paid booking | Two emails: HTML to the candidate, plain text to the professional |
| 6 | Refund | Approve then process a refund | `Refund approved`, then `Refund is being processed` |

Items 1–4 gate all account access and are the sign-off criteria. Items 5–6
additionally exercise the HTML path and depend on a completed payment.

Record for each: sent time, received time, inbox vs spam. The spam column is the
baseline to compare against once mail DNS is published.

**Escalate rather than treat as a mail fault:** duplicate emails, or a
"completed" notice with no matching database record. Both indicate BLK-04.

### Lessons learned

**A fail-closed guard is only as good as its coverage.** The pattern existed and
worked — it simply had not been applied to every subsystem that degrades
silently. The cost of the gap was total: no user could register or recover an
account.

**The rule going forward:** any subsystem with a silent fallback needs an entry in
`ProdConfigValidator`. Remaining candidates worth auditing — AI (`allow-mock`,
currently warn-only), Cloudinary/Supabase storage (warn-only, falls back to local
disk that does not survive a restart), and TURN (BLK-05, configured on the
frontend host and not reachable from this validator).

**Silent-swallow error handling needs a configuration-time counterpart.** The
mailer catching and logging failures is correct — an email must never break a
payment. But that choice moves the entire burden of detection to boot-time
validation and monitoring, and neither existed.

**Prefer validating the failure mode, not a proxy for it.** Checking only for a
null host would have missed the blank-host case, which reaches a different code
path with an identical outcome.

---

## BLK-02 — Always-on hosting

**STATUS: IMPLEMENTATION COMPLETE**
**STATUS: PENDING DEPLOYMENT**

### Root cause

`render.yaml` pinned `plan: free`. Render free web services idle out after
inactivity, and **a sleeping process runs no `@Scheduled` work**.

`SessionReminderService` queries `scheduledAt BETWEEN now AND now + 10min`. A
window that passes while the process is down is never revisited, so the reminder
is not delayed — it is permanently skipped. `GdTimerService` (30s room expiry)
and the verification-expiry sweep (6h) stop for the same reason. Separately,
users arriving for a booked, paid session pay a full cold start, and free-tier
WebSockets — the transport for the live interview room — are not stable.

This was **not a code defect**. The three schedulers are correct; they failed
because the host stopped running them. It was classified and handled as a
procurement decision.

### Implementation

`render.yaml` only:

- `plan: free` → `plan: starter` (always-on)
- `numInstances: 1` pinned explicitly
- Both surrounding comments rewritten, having been made false by the change

### Why `numInstances: 1` is part of this blocker

The plan change **removed a safety property**. Free tier made multi-instance
physically impossible; starter does not. A second instance breaks matchmaking,
chat history, the STOMP broker and the rate limiter — all of which hold
in-memory state — and causes all three `@Scheduled` jobs to double-fire.

Scaling up is the *reasonable* instinct when a paid service is under load, so
relying on a comment was insufficient. The blueprint now refuses on the
operator's behalf.

### Files modified

| File | Change |
|------|--------|
| `backend/render.yaml` | Plan, instance count, and the two comments invalidated by them. |

No Java, scheduled jobs, WebSocket code, Dockerfile or Hikari configuration was
touched. Fixing a hosting problem in application code would have been the wrong
layer.

### Tests added

**None, deliberately.** No test can assert "the hosting plan keeps the process
alive," and writing one would be theatre. Verification is operational only.

### Deployment prerequisites

1. A payment method on the Render account — Starter will not provision without one.
2. BLK-01's `SPRING_MAIL_*` variables set. Both blockers touch `render.yaml`, so
   the deploy that ships one ships the other, and a missing mail host fails the boot.
3. After deploy, confirm the dashboard shows plan **Starter**, instances **1**.
4. Record the real cold-start time from the logs.

### Production verification steps

Ordered by strength of evidence.

| # | Check | Method | Pass |
|---|-------|--------|------|
| 1 | Reminder survives idle | Book a session ~15 min out, leave the service untouched | Reminder email arrives ~10 min before start |
| 2 | Timers never stop | Idle 30+ min, then read logs across the window | Unbroken `GdTimerService` output every 30s |
| 3 | No cold start | Request any endpoint after 30 min idle | Immediate response |
| 4 | WebSocket stability | Hold a WebRTC session 10+ min | STOMP connection survives |
| 5 | Instance count | Render dashboard | Exactly 1 |

Check 2 is the strongest signal: continuous timer output across an idle window
directly proves the process never slept, which is the root cause.

### Rollback

Revert the `render.yaml` hunk and redeploy. Minutes, fully reversible, no data or
schema implications. The only lasting effect is accrued billing.

### Lessons learned

**Not every blocker is a code problem, and manufacturing code to look productive
is a failure of judgement.** The remediation was one plan value. Every
code-shaped alternative — keep-alive pings, self-warming schedulers — is a
workaround for not paying for the tier, and none of them address WebSocket
stability.

**Changing infrastructure can silently remove a guarantee.** The free tier was
enforcing an architectural constraint as a side effect of its limitations.
Upgrading removed that enforcement without removing the requirement. When a
constraint is currently satisfied by accident, pin it before the accident ends.

**Comments invalidated by your own change are part of the change.** Both edits
here required rewriting adjacent comments that became false — the same class of
defect as BLK-01's `(free tier already is)`.

### Known gaps after this blocker

**BLK-02 makes the reminder failure rare, not correct.** Every deploy restarts
the process; a reminder window passing during a restart is still permanently
skipped. Tracked as **FB-01** below.

---

## BLK-03 — Résumés moved to private storage

**STATUS: IMPLEMENTATION COMPLETE**
**STATUS: BLOCKED BY OPERATIONAL VERIFICATION**

### Root cause

`FileStorageService.saveResume()` routed to `store()`, which returns a **public
URL from all three backends** (Supabase public bucket, Cloudinary, local disk).
That URL was persisted in `developer_profile.resume_url`. No backend applied
access control to the object: no authentication, no expiry, no revocation — for
a document carrying name, phone, email, employment history and often an address.

The correct pattern already existed. `saveVerificationDocument()` writes to
private storage and is read only through an authenticated endpoint. Résumés were
classified as profile media alongside avatars rather than as personal data, and
never inherited it.

### Scope note

`resumeUrl` is returned only in `MeResponse` (the owner) and `AdminUserDtos`
(admins) — it is **not** in `PublicProfileDto`, so it was never served to other
users. The exposure was "readable by anyone holding the URL", not "listed
publicly". Still a blocker: URLs leak through history, referrers, screen shares
and support tickets, and deletion never revoked them.

### Implementation

Résumés now use the same private storage as verification documents:

- `saveResume` writes private and returns a locator (`sb:resumes/…` or `resumes/…`)
- `storePrivate()` extracted so résumés and verification documents share one path
- New authenticated reads: `GET /api/me/resume` (owner), `GET /api/admin/users/{id}/resume` (admin)
- `MeResponse` / `AdminUserDtos` emit those endpoints instead of a public URL
- Frontend fetches the bytes with auth and renders them as a `blob:` URL — an
  `<iframe>` cannot send an `Authorization` header, so the file could not simply
  be linked

`resolveLegacyResumePath()` handles rows written before this change. Only the
filename is carried over from the old URL, which makes it independent of which
backend wrote it — all three end in `/resumes/<filename>`.

### Files modified

| File | Change |
|------|--------|
| `V33__resume_private_storage.sql` | Adds `resume_path`. Additive — `resume_url` untouched. |
| `DeveloperProfile.java` | The new column. |
| `FileStorageService.java` | Private résumé writes; extracted `storePrivate()`; legacy resolver. |
| `UserService.java` | `updateResumePath`, `resumeStoredPath`, `hasResume`; `MeResponse` mapping. |
| `UserController.java` | Upload returns the endpoint; `GET /api/me/resume`. |
| `AdminController.java` | `GET /api/admin/users/{id}/resume`. |
| `AdminService.java` | Emits the admin endpoint, not the stored URL. |
| `app/src/lib/api.js` | `blobUrl()` — authenticated binary fetch. |
| `Settings.jsx`, `Profile.jsx`, `Admin.jsx` | Three call sites switched to it. |

Avatars remain public deliberately. `SupabaseStorageClient` needed no change.

### Tests added

`ResumePrivateStorageTest` — 9 cases: the locator is never a URL and never
contains `/object/public/`; round-trips through private storage; upload leaves
`resume_url` null; all three legacy URL shapes resolve; the new path wins over a
legacy one; traversal (`../`) and nested paths are rejected; no résumé throws;
non-PDF still rejected. Full suite: 102 passing.

### Deployment prerequisites — ORDER MATTERS

> Code alone does **not** close this blocker. Every object uploaded to date
> remains public until the bucket operation runs.

1. **Before deploying**, copy every object from `{public}/resumes/` to
   `{private}/resumes/`, preserving filenames exactly.
2. Deploy.
3. Confirm a **pre-existing** résumé still opens — proves legacy resolution and
   the copy.
4. **Only then** make the public bucket private, or delete `resumes/` from it.

Doing step 4 before step 3 breaks résumés for every existing user.

### Production verification steps

| # | Check | Expected |
|---|-------|----------|
| 1 | A résumé URL captured **before** the change | **403/404** — the proof the risk is gone |
| 2 | Upload a new résumé | Response contains an API path, not a public URL |
| 3 | `GET /api/me/resume` as owner | 200, PDF renders inline |
| 4 | Same as an unrelated user | 403 |
| 5 | Same anonymously | 401 |
| 6 | Admin opens a candidate résumé | 200 |
| 7 | A legacy résumé uploaded before this change | Still opens |

Check 1 is the only one that demonstrates the original risk is eliminated.

### Rollback

Revert the code. The migration is additive, so nothing needs restoring —
`resume_url` was never modified. **Moving objects out of the public bucket is not
reversible on the same timescale**, which is why it comes last.

### Lessons learned

**Classification drives protection.** Résumés were grouped with avatars as
"profile media" instead of with verification documents as "personal data". The
secure mechanism already existed; nothing routed résumés through it.

**Derive configuration from the repository before asking.** Which storage backend
production uses was fully answerable from `render.yaml` and the fallback order in
`FileStorageService` — asking would have wasted a round trip.

**A transport constraint can dictate the design.** An `<iframe>` cannot send an
`Authorization` header, which ruled out simply swapping the URL and made the
blob approach necessary rather than optional.

---

## BLK-04 — Email deferred until the transaction commits

**STATUS: IMPLEMENTATION COMPLETE**
**STATUS: PENDING DEPLOYMENT**

### Root cause

Every email is triggered from inside a `@Transactional` service method, and the
mailer is `@Async`. The async proxy hands the send to the executor **at call
time, not at commit**, so the send raced the transaction. A rollback left the
email already delivered — describing state that was never persisted.

The worst case was `RefundProcessingService.completeInternal()`: *"Your refund
has been completed"* for a refund with no database record, unexplainable by
support. `SessionReminderService` had a second-order version: it emailed, then
set `reminderSent = true`, so a rollback re-sent the whole batch a minute later.

### Why not the outbox from the architecture review

An outbox adds **durability**; the defect was **correctness**. Spring's
`afterCommit` synchronisation fixes correctness in one wrapper class with no new
tables, dispatcher or schema. Durability remains open as FB-06 — losing a
notification is strictly better than sending a false one.

### Implementation

`TransactionAwareMailer` is now the `@Primary` `Mailer`. It registers the send as
an `afterCommit` callback **on the caller's thread** — the only thread holding
the transaction context — and delegates from there. With no transaction it sends
immediately, preserving previous behaviour.

The deferral could not live inside `SmtpMailer`/`LoggingMailer`: `@Async` runs on
a pool thread where no transaction context exists, so the registration must
happen before the async hop.

### Files modified

| File | Change |
|------|--------|
| `TransactionAwareMailer.java` | New. The single deferral point. |
| `SmtpMailer.java` | `@Primary` removed — two primaries would be ambiguous. |

No calling service changed. The `Mailer` interface is untouched, so all eight
call sites work unmodified.

### A production-only bug this work uncovered

The first implementation injected `ObjectProvider<SmtpMailer>`. Because
`SmtpMailer` implements an interface, its `@Async` proxy is a **JDK dynamic
proxy** — a `Mailer`, but not assignable to `SmtpMailer`:

```
BeanNotOfRequiredTypeException: Bean named 'smtpMailer' is expected to be of type
'SmtpMailer' but was actually of type 'jdk.proxy2.$Proxy302'
```

That throws at startup **only where SMTP is configured — i.e. production**, and
never in dev or in most tests. Fixed by qualifying on bean name and typing the
provider as `Mailer`. Verified by a real prod-profile boot with SMTP set.

### Tests added

11 across three classes: deferral logic (no transaction → immediate; in
transaction → nothing until commit; **rollback sends nothing**; ordering;
arguments survive the deferral), real transaction semantics via
`TransactionTemplate` (commit sends, thrown exception does not,
`setRollbackOnly` does not), and SMTP bean wiring. Full suite: 114 passing.

### Rollback

Revert both files. No schema, no data, no API change.

### Deployment actions

None beyond deploying. Behaviour change is invisible when transactions commit.

### Known limit

Consistency, not durability. If the process dies between commit and callback the
email is lost. Tracked as **FB-06**.

---

## BLK-05 — TURN relay

**STATUS: BLOCKED BY PROCUREMENT**
(diagnostics implemented; the relay itself cannot be provisioned from this repo)

### Root cause

`getIceServers()` falls back to STUN-only when no TURN credentials are
configured. The failure mode is the worst kind: signalling succeeds, the UI
reports **LIVE**, and no media ever flows — a black tile with no audio on a paid
interview. The code's own comment notes symmetric NAT is *"very common on Indian
ISPs and mobile data"*, and that the previous free relay shut down.

### What could NOT be done here

TURN is configured through `VITE_*` variables on the frontend host. Provisioning
a provider and setting those requires infrastructure access and a paid account —
neither exists in this repository. **The blocker itself cannot be closed by code.**

### What WAS done

The silence was fixable, and silence was the dangerous part.

- `hasTurnRelay()` exported from `webrtc.js`; the resolved ICE list is inspected
  for any `turn:`/`turns:` entry.
- A `console.error` (not a warning) fires when no relay is configured, naming the
  exact environment variables to set.
- `LiveRoom` now explains an unrecoverable connection instead of leaving a black
  tile: after the dial loop exhausts, **and only when ICE actually reported
  `failed`**, it surfaces a message via the existing `connError` slot — naming
  the missing relay when that is the cause.

The `failed`-only condition matters: any other state usually means the other
person simply has not joined, and calling that a connection error would be wrong.

### Files modified

| File | Change |
|------|--------|
| `app/src/lib/webrtc.js` | Relay detection, `hasTurnRelay()`, loud misconfiguration error. |
| `app/src/pages/LiveRoom.jsx` | Explains a genuinely failed connection. |

`GDRoom` was left alone — the blocker concerns paid interviews, and it benefits
from the console error already. Tracked as FB-07.

### Tests

**None.** The repository has no frontend test runner (no vitest, no jest, no
`test` script). Adding one is out of scope for a launch blocker; the change is
verified by build plus the manual checks below.

### Required before launch — cannot be done from the repo

1. Provision a TURN provider.
2. Set `VITE_TURN_URLS` + `VITE_TURN_USERNAME` + `VITE_TURN_CREDENTIAL`, or
   `VITE_METERED_DOMAIN` + `VITE_METERED_API_KEY`, on the frontend host.
3. **Prove it:** a relay-only call connecting between two different mobile
   networks. Nothing short of that demonstrates the blocker is closed.
4. Confirm the browser console shows **no** `[webrtc] No TURN relay configured`
   error in production.

### Rollback

Revert both files. Diagnostics only — no behaviour change to a working call.

---

## Future Blockers

Issues found while implementing a blocker and **deliberately not fixed**, to keep
each change reviewable in isolation. None is a launch blocker; all are real.

| ID | Issue | Priority | Effort | Risk | Why deferred |
|----|-------|----------|--------|------|--------------|
| FB-01 | `SessionReminderService` has no catch-up. Its query window (`scheduledAt BETWEEN now AND now+10min`) is never revisited, so any downtime — including every deploy — permanently skips those reminders. | P1 | ~0.5d | Users silently miss interview reminders after each restart | Distinct defect from BLK-02; needs its own tests |
| FB-02 | `DB_POOL_SIZE` defaults to 30 and is now held continuously by an always-on instance. `application-prod.yml` warns it must be reconciled against Supabase's pooler ceiling. | P2 | ~0.5d incl. verification | Connection exhaustion under load | Requires the Supabase limit to be checked first |
| FB-03 | `render.yaml` marks Payments `(optional — omit for mock mode)`, but `ProdConfigValidator` has refused to boot without Razorpay credentials since before BLK-01. | P3 | ~5 min | Misleads whoever provisions the service | Comment-only; found during BLK-01 |
| FB-04 | `AccountDeletionService` deletes the database row but not stored objects — résumés and avatars survive account deletion. | P1 | ~1d | DPDP: defeats an explicit deletion right | Distinct defect from BLK-03; needs its own cycle |
| FB-05 | `resumeUrl` in `MeResponse` / `AdminUserDtos` now carries an API path, not a URL — the field name misleads. | P3 | ~0.5d | Developer confusion | Rename ripples through DTOs and frontend |
| FB-06 | Email is now consistent with the database but not durable: a crash between commit and the `afterCommit` callback loses the email silently. Needs a persistent outbox. | P2 | ~4–6d | Missed notifications, no record one was lost | BLK-04 fixed correctness; durability is a separate, larger change |
| FB-07 | `GDRoom` has no user-facing message when a peer connection fails, unlike `LiveRoom` after BLK-05. | P3 | ~0.5d | Silent failure in group rooms | Out of BLK-05 scope (paid interviews); benefits from the console error already |

