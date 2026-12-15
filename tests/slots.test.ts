import test from "node:test";
import assert from "node:assert/strict";
import {
  formatFullDateTime,
  formatShortDate,
  formatShortDateTime,
} from "../lib/clinic";
import {
  checkDateForDoctor,
  generateDoctorSlots,
  isPastDateTime,
  type DoctorRecord,
} from "../lib/slots";
import { normalizeClinicTime } from "../lib/ai";

const nadia: DoctorRecord = {
  id: "nadia",
  name: "Dr. Nadia Rehman",
  specialty: "General Physician",
  working_days: [1, 2, 3, 4, 5],
  start_time: "10:00",
  end_time: "13:00",
};

const kashif: DoctorRecord = {
  id: "kashif",
  name: "Dr. Kashif Mir",
  specialty: "Dentist",
  working_days: [1, 3, 5],
  start_time: "15:00",
  end_time: "18:00",
};

const amna: DoctorRecord = {
  id: "amna",
  name: "Dr. Amna Farooq",
  specialty: "Paediatrician",
  working_days: [2, 4],
  start_time: "11:00",
  end_time: "14:00",
};

test("30-minute slots generated accurately for each doctor", () => {
  assert.deepEqual(generateDoctorSlots(nadia), [
    "10:00",
    "10:30",
    "11:00",
    "11:30",
    "12:00",
    "12:30",
  ]);
  assert.deepEqual(generateDoctorSlots(kashif), [
    "15:00",
    "15:30",
    "16:00",
    "16:30",
    "17:00",
    "17:30",
  ]);
  assert.deepEqual(generateDoctorSlots(amna), [
    "11:00",
    "11:30",
    "12:00",
    "12:30",
    "13:00",
    "13:30",
  ]);
});

test("Full date and short date formatting match clinic requirements", () => {
  assert.equal(
    formatFullDateTime("2026-12-18", "11:00"),
    "Friday 18 December 2026 at 11:00"
  );
  assert.equal(formatShortDate("2026-12-15"), "Tue 15 Dec 2026");
  assert.equal(formatShortDateTime("2026-12-17", "11:00"), "Thu 17 Dec 11:00");
});

test("Closed weekends, past dates, and doctor working days enforced", () => {
  // 2026-12-15 is Tuesday (CLINIC_TODAY)
  assert.equal(isPastDateTime("2026-12-14", "11:00"), true);
  assert.equal(isPastDateTime("2026-12-15", "09:00"), true);
  assert.equal(isPastDateTime("2026-12-15", "10:00"), false);

  const satCheck = checkDateForDoctor(nadia, "2026-12-19");
  assert.equal(satCheck.ok, false);
  if (!satCheck.ok) assert.equal(satCheck.reasonCode, "weekend");

  const kashifTue = checkDateForDoctor(kashif, "2026-12-15");
  assert.equal(kashifTue.ok, false);
  if (!kashifTue.ok) assert.equal(kashifTue.reasonCode, "doctor_off");

  const kashifWed = checkDateForDoctor(kashif, "2026-12-16");
  assert.equal(kashifWed.ok, true);
});

test("Clinic time normalization converts afternoon shorthand like 4:00 to 16:00", () => {
  assert.equal(normalizeClinicTime("4:00"), "16:00");
  assert.equal(normalizeClinicTime("04:00"), "16:00");
  assert.equal(normalizeClinicTime("11:30"), "11:30");
  assert.equal(normalizeClinicTime("same"), "same");
});
