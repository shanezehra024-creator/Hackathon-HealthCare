import {
  addDaysYmd,
  CLINIC_NOW_TIME,
  formatFullDateTime,
  formatShortDateTime,
  getClinicToday,
  getDayOfWeek,
  parseYmd,
} from "./clinic";
import { getSql } from "./db";

export interface DoctorRecord {
  id: string;
  name: string;
  specialty: string;
  working_days: number[];
  start_time: string;
  end_time: string;
}

export interface SlotOption {
  date: string;
  time: string;
  doctorId: string;
  doctorName: string;
  label: string;
  shortLabel: string;
}

export type SlotValidationResult =
  | { ok: true }
  | {
      ok: false;
      reasonCode:
        | "invalid_date"
        | "invalid_time"
        | "past"
        | "weekend"
        | "doctor_off"
        | "outside_hours"
        | "taken";
      message: string;
    };

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function isValidDateString(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = parseYmd(ymd);
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTimeString(hhmm: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return false;
  const [h, m] = hhmm.split(":").map(Number);
  return h >= 0 && h <= 23 && (m === 0 || m === 30);
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function generateDoctorSlots(doctor: DoctorRecord): string[] {
  const start = toMinutes(doctor.start_time);
  const end = toMinutes(doctor.end_time);
  const slots: string[] = [];
  for (let t = start; t + 30 <= end; t += 30) {
    slots.push(fromMinutes(t));
  }
  return slots;
}

export function formatWorkingDays(days: number[]): string {
  if (
    days.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => days.includes(d))
  ) {
    return "Mon–Fri";
  }
  return days.map((d) => DAY_SHORT[d] || "").filter(Boolean).join(", ");
}

export function isPastDateTime(date: string, time?: string): boolean {
  const today = getClinicToday();
  if (date < today) return true;
  if (date === today && time && time <= CLINIC_NOW_TIME) return true;
  return false;
}

export function checkDateForDoctor(
  doctor: DoctorRecord,
  date: string
): SlotValidationResult {
  if (!isValidDateString(date)) {
    return {
      ok: false,
      reasonCode: "invalid_date",
      message: "Please provide a valid calendar date.",
    };
  }
  const today = getClinicToday();
  if (date < today) {
    return {
      ok: false,
      reasonCode: "past",
      message: `Cannot book in the past (${formatFullDateTime(date, "09:00").replace(" at 09:00", "")} is before today).`,
    };
  }
  const dow = getDayOfWeek(date);
  if (dow === 0 || dow === 6) {
    return {
      ok: false,
      reasonCode: "weekend",
      message: "The clinic is closed on Saturday and Sunday.",
    };
  }
  if (!doctor.working_days.includes(dow)) {
    return {
      ok: false,
      reasonCode: "doctor_off",
      message: `${doctor.name} (${doctor.specialty}) does not work on ${DAY_NAMES[dow]}s. Available: ${formatWorkingDays(doctor.working_days)}, ${doctor.start_time}–${doctor.end_time}.`,
    };
  }
  return { ok: true };
}

export function parseWorkingDays(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
        }
      } catch {
        // fall through to regex extraction
      }
    }
    const matches = trimmed.match(/\d+/g);
    if (matches) {
      return matches.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    }
  }
  return [];
}

export async function getDoctorsMap(): Promise<Map<string, DoctorRecord>> {
  const sql = getSql();
  const rows = await sql`
    SELECT id, name, specialty, working_days, start_time, end_time
    FROM doctors
    ORDER BY id
  `;
  const map = new Map<string, DoctorRecord>();
  for (const r of rows) {
    map.set(r.id as string, {
      id: r.id as string,
      name: r.name as string,
      specialty: r.specialty as string,
      working_days: parseWorkingDays(r.working_days),
      start_time: r.start_time as string,
      end_time: r.end_time as string,
    });
  }
  return map;
}

export async function validateSlotRequest(
  doctor: DoctorRecord,
  date: string,
  time: string,
  excludeAppointmentId?: number | null
): Promise<SlotValidationResult> {
  const dateCheck = checkDateForDoctor(doctor, date);
  if (!dateCheck.ok) return dateCheck;

  if (!isValidTimeString(time)) {
    return {
      ok: false,
      reasonCode: "invalid_time",
      message: `${doctor.name} offers 30-minute slots between ${doctor.start_time} and ${doctor.end_time}.`,
    };
  }

  const validSlots = generateDoctorSlots(doctor);
  if (!validSlots.includes(time)) {
    return {
      ok: false,
      reasonCode: "outside_hours",
      message: `${doctor.name} works ${doctor.start_time} to ${doctor.end_time} (last 30-minute slot starts at ${validSlots[validSlots.length - 1]}).`,
    };
  }

  if (isPastDateTime(date, time)) {
    return {
      ok: false,
      reasonCode: "past",
      message: `${formatFullDateTime(date, time)} is in the past.`,
    };
  }

  const sql = getSql();
  const excludeId = excludeAppointmentId ?? null;
  const conflicts = await sql`
    SELECT id
    FROM appointments
    WHERE doctor_id = ${doctor.id}
      AND date = ${date}
      AND time = ${time}
      AND status = 'BOOKED'
      AND (${excludeId}::int IS NULL OR id <> ${excludeId}::int)
    LIMIT 1
  `;

  if (conflicts.length > 0) {
    return {
      ok: false,
      reasonCode: "taken",
      message: `${doctor.name} is already booked on ${formatFullDateTime(date, time)}.`,
    };
  }

  return { ok: true };
}

export async function getFreeSlotsForDate(
  doctor: DoctorRecord,
  date: string,
  excludeAppointmentId?: number | null
): Promise<string[]> {
  if (!checkDateForDoctor(doctor, date).ok) return [];

  const sql = getSql();
  const excludeId = excludeAppointmentId ?? null;
  const booked = await sql`
    SELECT time
    FROM appointments
    WHERE doctor_id = ${doctor.id}
      AND date = ${date}
      AND status = 'BOOKED'
      AND (${excludeId}::int IS NULL OR id <> ${excludeId}::int)
  `;
  const bookedSet = new Set(booked.map((r) => r.time as string));
  return generateDoctorSlots(doctor).filter(
    (slot) => !bookedSet.has(slot) && !isPastDateTime(date, slot)
  );
}

export async function findNearestFreeSlots(
  doctor: DoctorRecord,
  requestedDate?: string | null,
  requestedTime?: string | null,
  excludeAppointmentId?: number | null,
  limit = 6
): Promise<SlotOption[]> {
  const today = getClinicToday();
  const startDate =
    requestedDate && isValidDateString(requestedDate) && requestedDate >= today
      ? requestedDate
      : today;
  const endDate = addDaysYmd(startDate, 21);

  const sql = getSql();
  const excludeId = excludeAppointmentId ?? null;
  const booked = await sql`
    SELECT date, time
    FROM appointments
    WHERE doctor_id = ${doctor.id}
      AND date >= ${startDate}
      AND date <= ${endDate}
      AND status = 'BOOKED'
      AND (${excludeId}::int IS NULL OR id <> ${excludeId}::int)
  `;

  const bookedByDate = new Map<string, Set<string>>();
  for (const row of booked) {
    const d = row.date as string;
    const t = row.time as string;
    if (!bookedByDate.has(d)) bookedByDate.set(d, new Set());
    bookedByDate.get(d)!.add(t);
  }

  const allSlots = generateDoctorSlots(doctor);
  const targetMinutes =
    requestedTime && /^\d{2}:\d{2}$/.test(requestedTime)
      ? toMinutes(requestedTime)
      : null;

  const results: SlotOption[] = [];
  let workingDaysCollected = 0;

  for (let offset = 0; offset <= 21 && results.length < limit; offset++) {
    const d = addDaysYmd(startDate, offset);
    if (!checkDateForDoctor(doctor, d).ok) continue;

    const busy = bookedByDate.get(d) ?? new Set<string>();
    let free = allSlots.filter(
      (slot) => !busy.has(slot) && !isPastDateTime(d, slot)
    );
    if (free.length === 0) continue;

    if (targetMinutes !== null) {
      free = [...free].sort(
        (a, b) =>
          Math.abs(toMinutes(a) - targetMinutes) -
          Math.abs(toMinutes(b) - targetMinutes)
      );
    }

    // On the exact requested day, offer up to 4 slots; on subsequent working days, up to 2 per day so multiple days show up clearly.
    const perDayCap = d === startDate ? Math.min(4, limit) : 2;
    const picked = free.slice(0, perDayCap).sort();
    for (const slot of picked) {
      if (results.length >= limit) break;
      results.push({
        date: d,
        time: slot,
        doctorId: doctor.id,
        doctorName: doctor.name,
        label: formatFullDateTime(d, slot),
        shortLabel: formatShortDateTime(d, slot),
      });
    }

    workingDaysCollected++;
    if (workingDaysCollected >= 3 && results.length >= 4) break;
  }

  return results;
}
