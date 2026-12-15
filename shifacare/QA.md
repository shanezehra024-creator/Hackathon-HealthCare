# QA / verification report – ShifaCare v3

## Executed in the generation environment

- Existing v2 frontend structure inspected; page components, navigation, and visual CSS retained. New integration replaces localStorage and fake login.
- `npm test` / `node --test tests/backend.test.js`: 17 dependency-free automated tests pass (including two mocked Supabase transport and Auth checks). These validate scheduling/calendar rules, scoped availability, authorization/stale proposals, conversation and safety logic, AI normalization via mocked response, fallback and cookie/row adapters. See actual command output when running yourself.
- JavaScript and JSX syntax/transpilation check using TypeScript's transpileModule: no syntax diagnostics (see final report for count). This is not an actual Vite build.
- Attempted frontend and backend `npm install`, both failed with `EAI_AGAIN` resolving `registry.npmjs.org` (frontend @vitejs/plugin-react, backend dotenv). Cannot launch the actual Express/Vite application here without those dependencies.
- No Supabase URL/key or AI credential was provided. The database migration, true Auth, RLS, DB constraint race, cookie refresh and actual AI provider calls have NOT been executed against a live Supabase service. No deployment was performed. No claim of end-to-end pass is made.

## Live automated test (not run here)

Follow README. With backend running and demo enabled, `npm --prefix backend run test:live` with `ALLOW_DESTRUCTIVE_SMOKE=true` resets the dedicated demo and tests:

- All five accounts, wrong password, unauthorized access, logout.
- Patient cannot reset or cancel another patient's appointment.
- Proposal creation doesn't change existing appointment; confirmation changes it and two independent sessions plus reception see it.
- Block occupied slot, weekend, doctor non-working day. Simultaneous proposals to one free slot: exactly one confirmation succeeds. Cancel and rebook released slot.
- Emergency and privacy chatbot; cancel proposal rejected without change. Direct patient RLS reads own records, direct write rejected.

## Manual browser checklist (run after setup)

1. In an incognito window log in as each of the five users. Check correct portal and account name; no patient can open reception features. Test incorrect password and sign out; refresh after successful sign-in.
2. As reception press Reset demo data. Ensure exactly three BOOKED records, no changes or chats. Check clinic date Tue 15 Dec 2026 and all doctor schedules.
3. As Bilal send `I'm busy the day after tomorrow, move my appointment to Friday at the same time.` Check loading, current and proposed dates, and pending confirmation. Before Confirm, inspect My appointments: still Thu 17 Dec 11:00. Press Confirm and verify Fri 18 Dec 11:00.
4. In a separate browser or device sign in as reception. Verify the updated appointment and change history; old slot is free. Test search by patient, doctor/date/status filtering, calendar and appointment details.
5. As Hira request Nadia Friday at 11:00. Verify conflict and actual alternatives. Select one and confirm. Verify notification, mark read, and persistence after refresh.
6. Test five-step manual booking, reschedule and cancellation both as patient and reception. Review details, cancel the dialog without mutation, then confirm. Cancelled rows remain visible. Check released slot is reusable.
7. Ask dentist Tuesday at 4, Nadia Saturday at 11, a past date, out-of-hours time and an incomplete request. Check valid alternatives. Try `parson busy hoon, Friday kar do` after reset, and `11:30 is fine` after a suggested slot. Chat rejection should not change the record.
8. Ask for all patients and an emergency such as severe chest pain/can't breathe. Verify privacy refusal / call 1122 or emergency department, no booking. Disable the AI key, restart backend and test clearly labeled fallback. Re-enable the provider and verify genuine model requests using provider dashboard/usage logs. Test error handling with invalid key.
9. Test every navigation item, reset, profile, details dialogs, calendar month navigation, doctor list, quick booking, notification list and logout. Check keyboard focus, scrolling, buttons and error states. Test 390px mobile, tablet and desktop.
10. Run `npm run build` and `npm start` with configured backend. For deployment, verify public production URL with HTTPS and two independent devices; ensure APP_ORIGIN matches. Never expose API keys in source, DevTools or frontend build.

Keep the app demo-only. For a production health system, additional security, privacy, reliability and clinical safety review is required.
