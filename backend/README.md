# InterviewAce — Backend

Spring Boot 3.4 · Java 21 · JPA · Flyway · JWT · WebSocket-ready.

## Quick start (local dev)

```bash
cd backend
mvn spring-boot:run
```

The app boots on **http://localhost:8080** with an embedded H2 database that
persists to `./data/dev.mv.db`. Swagger UI is at `http://localhost:8080/docs`,
H2 console at `http://localhost:8080/h2-console` (JDBC URL
`jdbc:h2:file:./data/dev;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE`, user `sa`,
no password).

Once the app is up, smoke-test the auth flow:

```bash
# Sign up a developer
curl -X POST http://localhost:8080/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"arjun@example.com","password":"hunter22!","name":"Arjun Mehta","role":"DEVELOPER"}'

# Log in
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"arjun@example.com","password":"hunter22!"}'

# Whoami (replace TOKEN)
curl http://localhost:8080/api/me -H "Authorization: Bearer TOKEN"
```

## What's wired in PR #1

- **Auth** — `/api/auth/signup`, `/api/auth/login`, `/api/auth/refresh`,
  `/api/auth/logout`. BCrypt-hashed passwords (cost 12), HS256 JWT access
  tokens (30 min TTL) + opaque refresh tokens (30 day TTL, stored in DB,
  revocable).
- **Users** — `/api/me` (whoami with role-shaped profile),
  `/api/me/profile` (PUT), `/api/me/avatar` (POST multipart),
  `/api/me/resume` (POST multipart, developer-only).
- **Files** — local disk storage at `./data/files/{avatars,resumes}/`
  served as static resources under `/files/**`. Swap for S3 in `prod` later.
- **Database schema** — full domain model migrated via Flyway in
  `db/migration/V1__initial_schema.sql`: users, profiles, sessions,
  requests, AI reports, transcripts, reviews, payments, payouts,
  notifications, community (posts/comments/votes), challenges, badges.
- **Security** — Spring Security with stateless JWT filter, CORS pinned
  to `interviewace.cors.allowed-origins`, method-level `@PreAuthorize`.
- **Error handling** — `GlobalExceptionHandler` returns RFC-7807-ish JSON
  bodies (`timestamp, status, error, message, details[]`).
- **Health + OpenAPI** — `/actuator/health`, `/actuator/health/liveness`,
  `/actuator/health/readiness`, OpenAPI JSON at `/v3/api-docs`, Swagger UI
  at `/docs`.

## What's coming in later PRs

- **PR #2** — Sessions module (request → accept → live room), Stranger
  matching queue (in-memory; Redis later), WebSocket endpoints for chat.
- **PR #3** — AI Interviewer (Anthropic Claude integration with prompt
  caching) + AI Report generation pipeline.
- **PR #4** — Community (posts/comments/votes), Leaderboard windowed
  queries, Notifications + delivery, Badges + Challenges.
- **PR #5** — Payments (Razorpay orders, webhooks, idempotent capture)
  and Payouts.
- **PR #6** — Frontend integration: replace mock data in `app/src/data/mock.js`
  with real REST clients; auth context, refresh-on-401 interceptor.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for module layout, security
model, and deployment plan.

## Environment variables

| Var | Required? | Notes |
|-----|-----------|-------|
| `SPRING_PROFILES_ACTIVE` | yes | `dev` (H2, default) or `prod` (Postgres) |
| `DATABASE_URL` | prod only | `jdbc:postgresql://host:5432/db?user=...&password=...` |
| `JWT_SECRET` | yes (prod) | At least 32 random bytes, base64 or hex |
| `ANTHROPIC_API_KEY` | optional | enables `/api/ai/*` features |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | optional | enables `/api/payments/*` |
| `FILES_ROOT` | optional | path for local file storage (default `./data/files`) |
| `FILES_PUBLIC_URL` | prod only | absolute URL the frontend uses to fetch uploads |
| `FRONTEND_URL` | yes | CORS allow-listed origin |
| `PORT` | optional | default `8080` |

## Deploy to Render

`render.yaml` declares the web service + Postgres database. Push to GitHub,
"New → Blueprint", point at this repo, hit deploy. JWT_SECRET auto-generates;
API keys are set as `sync: false` (you paste them once in the Render dashboard).
