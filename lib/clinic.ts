export const CLINIC_NAME = "ShifaCare Family Clinic";
export const CLINIC_CITY = "Islamabad";
export const CLINIC_TIMEZONE = "Asia/Karachi";
export const CLINIC_NOW_TIME = "09:00";
export const SLOT_MINUTES = 30;

export function getClinicToday(): string {
  const raw = process.env.CLINIC_TODAY?.trim();
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }
  return "2026-12-15";
}

const WEEKDAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const MONTHS_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(ymd: string, days: number): string {
  const dt = parseYmd(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatYmd(dt);
}

/** Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD string */
export function getDayOfWeek(ymd: string): number {
  return parseYmd(ymd).getUTCDay();
}

/** e.g. "Friday 18 December 2026" */
export function formatFullDate(ymd: string): string {
  const dt = parseYmd(ymd);
  const weekday = WEEKDAYS_FULL[dt.getUTCDay()];
  const day = dt.getUTCDate();
  const month = MONTHS_FULL[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${weekday} ${day} ${month} ${year}`;
}

/** e.g. "Friday 18 December 2026 at 11:00" */
export function formatFullDateTime(ymd: string, time: string): string {
  return `${formatFullDate(ymd)} at ${time}`;
}

/** e.g. "Tue 15 Dec 2026" */
export function formatShortDate(ymd: string): string {
  const dt = parseYmd(ymd);
  const weekday = WEEKDAYS_SHORT[dt.getUTCDay()];
  const day = dt.getUTCDate();
  const month = MONTHS_SHORT[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${weekday} ${day} ${month} ${year}`;
}

/** e.g. "Thu 17 Dec 11:00" */
export function formatShortDateTime(ymd: string, time: string): string {
  const dt = parseYmd(ymd);
  const weekday = WEEKDAYS_SHORT[dt.getUTCDay()];
  const day = dt.getUTCDate();
  const month = MONTHS_SHORT[dt.getUTCMonth()];
  return `${weekday} ${day} ${month} ${time}`;
}
