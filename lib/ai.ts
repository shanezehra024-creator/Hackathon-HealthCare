import OpenAI from "openai";
import { addDaysYmd, getClinicToday, getDayOfWeek } from "./clinic";
import type { DoctorRecord, SlotOption } from "./slots";

export type ChatIntent =
  | "book"
  | "reschedule"
  | "cancel"
  | "availability"
  | "my_appointments"
  | "list_doctors"
  | "followup"
  | "emergency"
  | "privacy"
  | "medical"
  | "other";

export interface PatientAppointmentSummary {
  id: number;
  doctor_id: string;
  doctor_name: string;
  date: string;
  time: string;
  reason: string;
}

export interface ChatDraft {
  action?: "book" | "reschedule" | "cancel" | "availability";
  doctorId?: string | null;
  appointmentId?: number | null;
  date?: string | null;
  time?: string | null;
  reason?: string | null;
  offeredSlots?: SlotOption[];
}

export interface AiIntentResult {
  intent: ChatIntent;
  doctor: string | null;
  appointment_id: number | null;
  date: string | null;
  time: string | null; // "HH:MM" or "same" or null
  reason: string | null;
}

const VALID_INTENTS = new Set<ChatIntent>([
  "book",
  "reschedule",
  "cancel",
  "availability",
  "my_appointments",
  "list_doctors",
  "followup",
  "emergency",
  "privacy",
  "medical",
  "other",
]);

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function buildCalendar15Days(today: string): string {
  const parts: string[] = [];
  for (let i = 0; i < 15; i++) {
    const d = addDaysYmd(today, i);
    const dow = getDayOfWeek(d);
    const day = WEEKDAYS_SHORT[dow];
    let tag = "";
    if (i === 0) tag = "(today)";
    else if (i === 1) tag = "(kal/tomorrow)";
    else if (i === 2) tag = "(parson)";
    parts.push(`${d}=${day}${tag}`);
  }
  return parts.join(", ");
}

export function normalizeClinicTime(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === "null") return null;
  if (trimmed === "same") return "same";

  const m = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return null;
  }
  // Clinic operates 10:00–18:00; 1..6 means 13:00..18:00 ("at 4" -> 16:00).
  if (hour >= 1 && hour <= 6) {
    hour += 12;
  }
  if (hour < 0 || hour > 23) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function sanitizeAiPayload(raw: Record<string, unknown>): AiIntentResult {
  const intentRaw = typeof raw.intent === "string" ? raw.intent.trim() : "other";
  const intent: ChatIntent = VALID_INTENTS.has(intentRaw as ChatIntent)
    ? (intentRaw as ChatIntent)
    : "other";

  let doctor: string | null = null;
  if (typeof raw.doctor === "string") {
    const d = raw.doctor.trim().toLowerCase();
    if (d === "nadia" || d === "kashif" || d === "amna") doctor = d;
  }

  let appointmentId: number | null = null;
  if (typeof raw.appointment_id === "number" && Number.isInteger(raw.appointment_id)) {
    appointmentId = raw.appointment_id;
  } else if (typeof raw.appointment_id === "string" && /^\d+$/.test(raw.appointment_id.trim())) {
    appointmentId = Number(raw.appointment_id.trim());
  }

  let date: string | null = null;
  if (typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date.trim())) {
    date = raw.date.trim();
  }

  const time = normalizeClinicTime(raw.time);
  const reason =
    typeof raw.reason === "string" && raw.reason.trim() && raw.reason.trim() !== "null"
      ? raw.reason.trim().slice(0, 120)
      : null;

  return {
    intent,
    doctor,
    appointment_id: appointmentId,
    date,
    time,
    reason,
  };
}

function buildSystemPrompt(
  doctors: DoctorRecord[],
  appointments: PatientAppointmentSummary[],
  draft: ChatDraft | null
): string {
  const today = getClinicToday();
  const cal = buildCalendar15Days(today);
  const docLines = doctors
    .map((d) => `${d.id}: ${d.name} (${d.specialty}) ${d.start_time}-${d.end_time}`)
    .join(" | ");
  const apptText =
    appointments.length > 0
      ? JSON.stringify(
          appointments.map((a) => ({
            id: a.id,
            doctor: a.doctor_id,
            date: a.date,
            time: a.time,
          }))
        )
      : "none";
  const draftText = draft
    ? JSON.stringify({
        action: draft.action ?? null,
        doctor: draft.doctorId ?? null,
        appointment_id: draft.appointmentId ?? null,
        date: draft.date ?? null,
        time: draft.time ?? null,
        offered: (draft.offeredSlots ?? []).map((s) => `${s.date} ${s.time}`),
      })
    : "none";

  return [
    `You extract scheduling intent JSON for ShifaCare Clinic (English & Roman Urdu).`,
    `Calendar (15d): ${cal}`,
    `Doctors: ${docLines}`,
    `Patient appointments: ${apptText}`,
    `Draft: ${draftText}`,
    `Rules:`,
    `- Return JSON ONLY with keys: intent, doctor, appointment_id, date, time, reason.`,
    `- intent: book | reschedule | cancel | availability | my_appointments | list_doctors | followup | emergency | privacy | medical | other.`,
    `- doctor: "nadia" | "kashif" | "amna" | null.`,
    `- date: "YYYY-MM-DD" or null. ALWAYS extract the requested date even if it falls on Sat/Sun or a doctor's off-day (the backend checks availability). For reschedule, date is ALWAYS the NEW target date.`,
    `- time: "HH:MM" (24h, e.g. "at 4"="16:00", "at 11"="11:00"), "same", or null.`,
    `- For reschedule: if user says "same time" or moves to a day without asking for free slots (e.g. "Friday kar do"), set time="same".`,
    `- If user picks a time/date from offered slots (e.g. "11:30 is fine"), set intent="followup".`,
    `- Requests for other patients or a doctor's patients -> intent="privacy".`,
    `- Requests for diagnosis, medicine names, or doses -> intent="medical".`,
  ].join("\n");
}

async function callGroqModel(
  client: OpenAI,
  model: string,
  systemPrompt: string,
  userMessage: string
): Promise<AiIntentResult> {
  const completion = await client.chat.completions.create({
    model,
    temperature: 0,
    reasoning_effort: "low",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error("Empty response from AI model.");
  }

  const parsed = JSON.parse(content) as Record<string, unknown>;
  return sanitizeAiPayload(parsed);
}

export async function extractIntentWithGroq(
  userMessage: string,
  doctors: DoctorRecord[],
  appointments: PatientAppointmentSummary[],
  draft: ChatDraft | null
): Promise<AiIntentResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  const client = new OpenAI({
    apiKey,
    baseURL: "https://api.groq.com/openai/v1",
    timeout: 8000,
    maxRetries: 0,
  });

  const systemPrompt = buildSystemPrompt(doctors, appointments, draft);

  try {
    return await callGroqModel(
      client,
      "openai/gpt-oss-120b",
      systemPrompt,
      userMessage
    );
  } catch (primaryErr) {
    console.warn(
      "Primary Groq model failed, trying backup openai/gpt-oss-20b:",
      primaryErr instanceof Error ? primaryErr.message : primaryErr
    );
    return await callGroqModel(
      client,
      "openai/gpt-oss-20b",
      systemPrompt,
      userMessage
    );
  }
}
