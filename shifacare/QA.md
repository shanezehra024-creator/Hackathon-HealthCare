# Verification checklist

Run the following on a machine with npm registry access:

```bash
npm install
npm test
npm run build
npm run dev
```

## Browser acceptance checks

| Check | Expected |
|---|---|
| Wrong password | Error; no session |
| Five exact demo accounts | Correct names and role workspaces |
| Every sidebar link | Corresponding functional page |
| Patient permissions | Only own appointment records, chat and notifications |
| Reception permissions | All patients and management controls |
| Initial appointments | Exactly three booked rows; Hira has none |
| Booking wizard | Valid doctor/date/time, review, confirmation, success |
| Before confirmation | No appointment changed |
| Saturday or invalid doctor day | No available slots; alternative date where available |
| Last slot | 30 minutes before closing |
| Occupied slot | Not offered; conflicting confirmation rejected |
| Reschedule | Original slot freed, same appointment ID |
| Cancel / decline | Decline keeps record unchanged; confirmed cancellation retains history and releases slot |
| Reception creates a visit | Selected patient receives record and notification |
| Chat follow-ups | Pending context supports date, time, yes/no and common Roman Urdu |
| Emergency | Call 1122 or nearest emergency department; no booking |
| Search and filters | Matching records only; Clear filters restores list |
| Calendar | Navigate months, select day, inspect appointment |
| Notifications / history | Confirmed changes only, correct patient, acting account logged |
| Refresh / sign out and in | Data remains, appropriate user restored on refresh |
| Reset | Original three bookings and no chats or change log |
| Desktop / tablet / mobile | Navigate at 1440, 768, 390px; no horizontal page overflow |

## Actual validation during creation

- 15/15 Node tests passed, covering seed, all five demo credentials, local storage functions, date/time parsing, booking/rescheduling/cancellation, conflict revalidation, ownership, receptionist actor, invalid input, emergency, privacy and conversation behavior.
- All 13 JavaScript/JSX source modules transpiled with no syntax errors.
- Main UI flows passed in a temporary Chromium compatibility harness. Because npm dependency download was blocked, that harness used locally available React 16, compatibility shims for fragments/refs, substitute icons, and in-memory localStorage. It did not verify the actual bundled runtime, final icon rendering, or real storage across browser refresh. No production build or deployment is claimed.
