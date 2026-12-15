# ShifaCare — AI Clinic Booking Assistant

ShifaCare is an interactive, browser-only university hackathon prototype for a fictional clinic in Islamabad. The application supports two role-based workspaces and a local, rule-based scheduling assistant. It does not use an external AI service, backend, or database.

## Quick start

Prerequisites: Node.js 20 or 22 (LTS recommended) and npm. Internet access to the npm registry is required for the initial install.

```bash
npm install
npm run dev
```

Open the address printed in the terminal (normally `http://localhost:5173`).

```bash
npm test        # built-in Node test runner; no installed packages required
npm run build   # production bundle to dist/
npm run preview # serve the built bundle locally
```

## Demo accounts

All accounts use password `Demo123!`. Select an account on the login page to fill its credentials, then sign in.

| Role | Email | Name |
| --- | --- | --- |
| Receptionist | reception@shifacare.example | Reception |
| Patient | bilal@shifacare.example | Bilal Hassan |
| Patient | usama@shifacare.example | Usama Tariq |
| Patient | rabia@shifacare.example | Rabia Anwar |
| Patient | hira@shifacare.example | Hira Siddiqui |

The fixed clinic clock is **Tuesday, 15 December 2026 at 09:00, Asia/Karachi**. See `src/lib/config.js` to change the demo clock. The exact original appointments are seeded only when no valid saved dataset exists. Reception can reset the data from its dashboard.

## Features

### Patient
- Dashboard with upcoming visits, personal appointment history and notifications.
- Five-stage guided booking: doctor, date, available time, review and confirmation.
- Doctor listing and availability lookup, personal calendar, profile, and emergency information.
- Appointment details, reschedule and cancellation dialogs.
- Local conversational assistant with date and time parsing, English and common Roman Urdu phrases, follow-up questions, availability suggestions and explicit confirmation.

### Receptionist
- Overview statistics and chart derived from booked appointments.
- All appointments table with patient search, doctor/date/status filters and details.
- Booking for any demo patient, rescheduling and cancellation.
- Calendar, doctor availability, change log, notifications and profile.
- Reset demo data with confirmation.

## Design system

The visual identity is clinical teal (`#087e83`), deep navy (`#173448`), pale neutral (`#f4f8f8`) and white. Cards use soft borders and shadows. Booked/cancelled statuses use text and color. Typography uses a system sans-serif stack (no remote font required). Lucide React provides the icons. CSS and Tailwind utilities provide responsive desktop, tablet and mobile layouts. Motion respects the system reduced-motion setting.

## Project layout

```text
src/
  components/
    Login.jsx       Demo login and account hints
    UI.jsx          Shared Lucide icons, brand, cards, status, modal
    Patient.jsx     Patient dashboard, appointment cards and chat
    Reception.jsx   Reception overview, management table and activity
    Booking.jsx     Five-step booking and rescheduling workflow
    Extras.jsx      Calendar, profiles, notifications, doctor availability, emergency
  lib/
    config.js       Clinic clock, doctor schedules, demo accounts and seed
    dates.js        Date/time helpers and conversational date parsing
    appointments.js Slot validation, alternatives, confirmed mutations
    chat.js         Local intent processing and pending proposals
    storage.js      Browser persistence, demo login and Web Locks integration
  App.jsx           Role navigation, shared state, actions and confirmation handling
  main.jsx          Vite React entry
  styles.css        Design tokens, components, responsive layout
 tests/
  clinic.test.js    Automated logic tests
```

## How the application works

Every page reads the same browser dataset. Booking, rescheduling and cancellation produce a proposal and do not mutate appointments until the user explicitly confirms. `commit()` loads the current state via the application action, verifies actor/appointment ownership, checks date and time validity, doctor working days and hours, 30-minute boundaries and active slot conflicts. Rescheduling updates the existing appointment ID; cancellation retains the record and frees the slot. Successful changes add an activity entry, including the acting account, which is also used for notifications. The chat never saves appointments directly: it proposes a mutation to the same commit function used by the guided interface.

The application keeps one demo session per browser origin in localStorage. Login checks the five predefined demo accounts. The storage event synchronizes participating tabs; Web Locks serialize changes in browsers that support them. When Web Locks are not available, simultaneous tab writes are not guaranteed safe.

## Suggested demonstration

1. Sign in as reception and reset demo data. Sign out.
2. Sign in as Bilal. Ask the assistant: `I'm busy the day after tomorrow, move my appointment to Friday, same time.`
3. Verify the Thursday appointment remains unchanged before confirmation. Confirm and verify the appointment is now Friday 18 December at 11 AM.
4. Sign in as reception. The new date appears in the table and in change history.
5. Sign in as Hira. Ask `Book Dr. Nadia Friday at 11`. The assistant blocks the occupied slot and offers real alternatives. Choose an alternate slot and confirm.
6. Open Book a visit to use the five-stage guided booking. Test cancellation, profile, calendar and notifications.
7. Try `Dentist on Tuesday at 4`, `Book Dr. Nadia on Saturday at 11`, or `Parson busy hoon, Friday kar do` (the last works when a patient has an existing matching appointment).
8. Try `I have severe chest pain and can't breathe properly`. The assistant directs the patient to immediate emergency care, without booking or diagnosis.

## Verification

15 automated Node logic tests passed in the creation environment. JavaScript/JSX syntax was checked using TypeScript transpilation. A temporary Chromium compatibility harness exercised all five logins, every sidebar destination for both roles, chat rescheduling and conflict alternatives, patient and reception guided booking, receptionist reschedule/cancellation, search, calendar, notifications, reset and mobile layout at 390px. It used an older locally installed React runtime, temporary substitute icons and in-memory storage because the npm registry was inaccessible. The harness is not part of this project and does not establish that the actual React 18/Vite/Lucide production build passes. The actual production build and real-browser refresh persistence must be checked after `npm install`. Persistence itself was tested at the storage-module level. See `QA.md` for verification steps.

## Limitations and official challenge compliance

- This is intentionally a frontend-only demo, not a real medical system. The assistant is rule-based and may ask for clarification on unfamiliar language. No diagnosis or medical advice is provided.
- All accounts and data are fictional and stored in the browser. Local demo access controls can be bypassed by someone inspecting or modifying browser storage; they are not a security boundary. Do not enter actual patient information.
- Data is shared only within the same browser origin, not across devices or independent browser profiles. Double-booking prevention is local, not a database guarantee across users/devices.
- The official challenge requires a real database, a shared online deployment, backend enforcement and AI interpretation. Those requirements are not satisfied by this requested prototype. A backend migration is required before a compliant final submission.
- No team name, members, deployment link or video link were supplied. Add these when preparing the official submission, and follow the event deadline and originality rules.
