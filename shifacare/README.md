# ShifaCare – AI Clinic Booking Assistant v3.0

A full-stack extension of the existing ShifaCare v2 frontend (React, Vite, JavaScript, Tailwind, Lucide). It retains the existing dashboard, booking wizard, appointment details, calendar, profile, chat, CSS and responsive navigation. The original localStorage application database and local login have been removed. Express connects to Supabase Auth and PostgreSQL. A server-side OpenAI-compatible provider interprets patient messages; deterministic services and PostgreSQL are responsible for booking. This is a **fictional clinic hackathon MVP**, not a production healthcare system.

## Setup (do these in order)

### 1. Prerequisites

Install Node.js 20+ (Node 22 recommended), npm, Git and VS Code. Extract the ZIP, open `shifacare-fullstack` as the workspace and keep the frontend and backend together. Do not copy only the backend directory: it imports shared date and scheduling helpers from `src/lib`.

```sh
npm install
npm --prefix backend install
```

### 2. Create a dedicated Supabase project

1. Visit https://supabase.com/dashboard and sign in. Create a new project, select a region, and use a strong database password. Do not use a database with real patient records.
2. Open **SQL Editor**, create a new query, paste the full contents of `supabase/migrations/001_schema.sql`, and click Run. Then create a second query and run `002_transactions.sql`. Run each file exactly once in a fresh project. Do not rerun the schema over an existing project. The SQL creates the tables, partial unique index, read-only RLS policies, doctor seeds, clinic clock and transaction functions.
3. Ensure the public schema Data API is enabled. In the project's **Connect** dialog or **Settings → API Keys**, copy your project URL, publishable key (or legacy anon JWT), and backend secret key (or legacy service_role JWT). Never place the backend key in a frontend `VITE_` variable. See https://supabase.com/docs/guides/getting-started/api-keys.
4. Under Authentication settings, enable email/password sign-in. Disable public signups if the project is dedicated to this challenge. The script uses the Auth admin API to create already-confirmed fictional users; no email, OTP or captcha is required. Do not turn on extra authentication steps for these accounts.

### 3. Configure environment files

Copy `backend/.env.example` to `backend/.env` and root `.env.example` to root `.env` (or use your editor to duplicate the files). Bash commands:

```sh
cp backend/.env.example backend/.env
cp .env.example .env
```

PowerShell equivalents:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item .env.example .env
```

Edit **backend/.env**:

```dotenv
PORT=4000
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SECRET_OR_SERVICE_ROLE_KEY
DEMO_PASSWORD=Demo123!
DEMO_RESET_ENABLED=true
APP_ORIGIN=http://localhost:5173
NODE_ENV=development
AI_BASE_URL=https://openrouter.ai/api/v1
AI_API_KEY=
AI_MODEL=
```

The `DEMO_PASSWORD` above is the publicly specified fictional hackathon password; it is not a real secret or embedded in application source. Use that exact value for judging. Store real keys only in your local backend environment or hosting platform secret settings. The root `.env` only needs `VITE_API_BASE_URL=/api`; Vite proxies this path to Express on port 4000.

| Variable | Meaning |
|---|---|
| PORT | Express server port; Vite's dev proxy defaults to 4000 |
| SUPABASE_URL | Project HTTPS URL from Connect |
| SUPABASE_ANON_KEY | Supabase publishable key or legacy anon JWT, used for Auth requests |
| SUPABASE_SERVICE_ROLE_KEY | Supabase secret key or legacy service_role JWT; backend only |
| DEMO_PASSWORD | Used by the explicit demo provisioning script only |
| DEMO_RESET_ENABLED | Set true only for the dedicated fictional judging environment |
| APP_ORIGIN | Exact frontend origin, no trailing slash; used for CORS/origin checks |
| NODE_ENV | development locally, production for HTTPS deployment |
| AI_BASE_URL | OpenAI-compatible API base, ending in /v1 |
| AI_API_KEY | AI provider API key; backend only |
| AI_MODEL | Exact available model identifier from provider |
| ALLOW_DESTRUCTIVE_SMOKE | Opt-in for integration test that resets the demo |
| SMOKE_API_URL | API URL used by the live smoke test |
| VITE_API_BASE_URL | Public frontend API path; `/api` recommended |

### 4. Provision the demo accounts and data

```sh
npm --prefix backend run seed
```

This creates or updates the five exact Auth accounts, marks their email addresses confirmed, and upserts role profiles. The reset RPC initializes three appointments once using a durable initialization marker; rerunning the seed script resets demo passwords but does not erase changed appointments. It must not be run against real patient data. Verify users in **Authentication → Users**, and profiles/appointments in **Table Editor**. The `profiles.id` is the actual Auth user UUID.

| Email | Role |
|---|---|
| reception@shifacare.example | Receptionist |
| bilal@shifacare.example | Patient (Bilal Hassan) |
| usama@shifacare.example | Patient (Usama Tariq) |
| rabia@shifacare.example | Patient (Rabia Anwar) |
| hira@shifacare.example | Patient (Hira Siddiqui) |

All five use `Demo123!` for this fictional challenge. There is no public patient registration in the MVP (the official challenge requires demo logins, not signup). Reception's Reset demo data restores the three original bookings, deletes chats, notifications, history and pending proposals. It does not recreate passwords, identities or doctors; use the provisioning script if account setup needs repair. Reset refuses to run if non-demo profiles exist.

### 5. Configure the AI

Open https://openrouter.ai/keys, create an API key in your own account and put it in `AI_API_KEY`. Browse https://openrouter.ai/models for a currently available model you have quota to call. Copy its exact ID into `AI_MODEL`. The service uses `/chat/completions` and expects JSON containing a normalized scheduling request. It is compatible with other OpenAI-style providers if you change `AI_BASE_URL`, key and model. No specific model or free-tier quota is promised. Do not use real medical or identifying information in the demo; when enabled, the provider receives the fictional patient's request, their own booking reference/details, the clinic clock and public doctor information.

If either key or model is missing, the assistant explicitly identifies its rule-based fallback. If the provider returns an error, malformed JSON or times out, it explains that it is using the fallback instead. It never pretends a model call succeeded.

### 6. Start the application

Terminal 1 (root directory):

```sh
npm run dev:api
```

Terminal 2:

```sh
npm run dev
```

Open http://localhost:5173 (use `localhost` consistently for both terminals, not a mixture of `localhost` and `127.0.0.1`). Check http://localhost:4000/api/health to see configuration flags. This health route confirms environment variables are present, not actual database or AI connectivity. If Vite selects a different port, update APP_ORIGIN accordingly. Sign in using the demo account hints and the password above. Login errors and API failures are surfaced in the interface.

## Architecture and confirmation boundary

```
React UI -> same-origin /api -> Express middleware -> Supabase Auth
                                       |         -> PostgreSQL via Data API
                                       |         -> service-only transactional RPCs
                                       -> optional AI intent normalization
                                       -> deterministic scheduling engine
```

- Supabase Auth verifies passwords, issues access/refresh tokens and stores password hashes. Express stores tokens in HttpOnly SameSite=Strict cookies, Secure in production, validates the authenticated user with Supabase and looks up their role in the database on protected requests. No browser localStorage is used. CORS restricts the configured origin and a custom request header protects mutations from ordinary cross-site form submissions. User roles from the client are not trusted.
- `/state` returns a scoped snapshot: patients receive only their own appointment/profile/notification/chat/history records and anonymized occupied doctor/date/time slots. Reception receives authorized clinic records. The frontend reads this data and polls every eight seconds while idle; after mutations it fetches a fresh snapshot. Manual search/filter/calendar operate on the authenticated scoped snapshot. No hardcoded appointment dataset remains in the frontend.
- The server checks date, doctor working days, duration, slot, actor and old appointment details when creating a pending proposal. Proposals expire after ten minutes. Confirming an actor-owned proposal invokes a database transaction. That transaction revalidates all business rules, locks the proposal and old appointment row, writes the appointment, writes history and notifications, and consumes the proposal. PostgreSQL's partial unique index on `(doctor_id, appointment_date, start_time)` for BOOKED rows blocks simultaneous confirmations for the same slot. CANCELLED/COMPLETED rows are not included in the unique index.
- The AI receives only the authenticated patient's own context. It cannot call mutation APIs, choose an actor, directly alter data or issue a confirmation. The deterministic interpreter checks the requested schedule using database-derived data, presents alternatives, and stores a pending proposal. Only an actual user Confirm button or explicit yes against an existing pending request can finalize it. A user rejection discards the pending proposal. Emergency/privacy rules are checked before provider use; scheduling only, no diagnosis or medicine recommendations.
- RLS additionally restricts direct authenticated Data API reads; direct client writes and execution of privileged RPCs are revoked. Express uses a privileged server-side key, so its explicit scoped authorization is essential. Database functions must not be granted to anon/authenticated roles.
- The fixed demo clock is stored in `clinic_settings`, not duplicated across the app. To change the demo date/time (when requested by organizers): `update public.clinic_settings set today='2026-12-15', clinic_time='09:00' where id=1;`. Seed appointment dates stay exactly as specified by the challenge. The default clinic timezone is Asia/Karachi. Date-only values are local clinic dates, not browser-local timestamps.

## Test

Dependency-free automated service/unit tests:

```sh
npm test
```

After configuring and running the real backend, run a deliberately destructive live test **only against the dedicated demo project**. Set `ALLOW_DESTRUCTIVE_SMOKE=true` in `backend/.env`, then:

```sh
npm --prefix backend run test:live
```

It resets the demo before and after exercising logins, authorization, proposal/confirmation boundaries, cross-session persistence, simultaneous booking confirmations, cancellation/slot reuse, direct RLS and chatbot safety. Set the flag back to false afterward. Review `QA.md` for the manual browser walkthrough and current verification status.

## Deployment (not performed)

Use one Node host (e.g. Render/Railway) for Express + the built Vite UI and Supabase for Auth/database. This same-origin design avoids cross-site cookie issues. Connect your private or public GitHub repository only when you decide to deploy. Configure:

- Root directory: repository root.
- Build command: `npm install && npm --prefix backend install && npm run build`.
- Start command: `npm start` (Express serves `dist/` and `/api`).
- Runtime: Node.js 20+.
- Set backend environment variables in the host dashboard, `NODE_ENV=production` and `APP_ORIGIN=https://YOUR_PUBLIC_DOMAIN`. The hosting platform may set `PORT`; Express honors it. Leave frontend API URL `/api`. Use HTTPS, no public hosting login/protection in front of the app. Do not put `.env` files in the repository. Set `DEMO_RESET_ENABLED=true` only on the dedicated fictional challenge instance.
- Apply migrations and provision demo users before deploying. Verify every login in an incognito window and on mobile data. Check AI quota and provider access before judging. Do not redeploy after the hackathon deadline. The official challenge requires a public live URL, a public repo and a video link <=3 minutes; add your team details, live link, video link, and known limitations to the README before submission. No publishing or deployment has been done by this package.

## Known limitations / choices

This is a full-stack MVP implementation, not a claim of production readiness. The actual Supabase instance and provider have not been configured here. Real end-to-end tests and PostgreSQL migration execution remain necessary. npm registry DNS was unavailable in the generation environment; the actual Vite and Express dependency builds were not verified. The chatbot is a bounded scheduling engine with AI normalization rather than an unrestricted medical chatbot, and the fallback handles common phrases rather than every possible language. Multi-step chat requests are serialized within one Express process; horizontal scaling would require a distributed conversation lock/version check. Database uniqueness and confirmation transactions protect appointment mutations independently of process count. Polling (not push realtime) updates other devices after up to eight seconds under normal connectivity. Completed status can be displayed/filterable but no clinical completion workflow is included. No public registration, doctor account bonus, payment, email/SMS reminders, or real patient record handling is included. Rate limiting is in memory, appropriate for a single-instance demonstration; review it, token/session strategy, logging, backup, consent, emergency detection, data retention and RLS before any real-world use.

## Structure

```
shifacare-fullstack/
  src/                  Existing React UI + new API client and scoped state
  public/               Existing favicon
  backend/
    src/index.js        Express app, CORS, security headers, static frontend
    src/middleware/     Supabase session verification and role checks
    src/routes/         REST handlers
    src/services/       Supabase transport, data and assistant services
    scripts/           Demo provisioning and live test
  supabase/migrations/   Schema, RLS, unique index, transactional functions
  tests/                Automated service/logic tests
  docs/API.md           API reference
  QA.md                 Verification and browser checklist
```
