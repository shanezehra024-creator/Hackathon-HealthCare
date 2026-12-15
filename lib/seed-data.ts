import bcrypt from "bcryptjs";
import { getSql } from "./db";

export type UserRole = "patient" | "reception" | "doctor";

export const SEED_DOCTORS = [
  {
    id: "nadia",
    name: "Dr. Nadia Rehman",
    specialty: "General Physician",
    working_days: '{"1","2","3","4","5"}',
    start_time: "10:00",
    end_time: "13:00",
  },
  {
    id: "kashif",
    name: "Dr. Kashif Mir",
    specialty: "Dentist",
    working_days: '{"1","3","5"}',
    start_time: "15:00",
    end_time: "18:00",
  },
  {
    id: "amna",
    name: "Dr. Amna Farooq",
    specialty: "Paediatrician",
    working_days: '{"2","4"}',
    start_time: "11:00",
    end_time: "14:00",
  },
] as const;

export const SEED_USERS: ReadonlyArray<{
  id: string;
  email: string;
  name: string;
  role: UserRole;
  doctor_id: string | null;
}> = [
  {
    id: "reception",
    email: "reception@shifacare.example",
    name: "Reception",
    role: "reception",
    doctor_id: null,
  },
  {
    id: "bilal",
    email: "bilal@shifacare.example",
    name: "Bilal Hassan",
    role: "patient",
    doctor_id: null,
  },
  {
    id: "usama",
    email: "usama@shifacare.example",
    name: "Usama Tariq",
    role: "patient",
    doctor_id: null,
  },
  {
    id: "rabia",
    email: "rabia@shifacare.example",
    name: "Rabia Anwar",
    role: "patient",
    doctor_id: null,
  },
  {
    id: "hira",
    email: "hira@shifacare.example",
    name: "Hira Siddiqui",
    role: "patient",
    doctor_id: null,
  },
  {
    id: "nadia",
    email: "nadia@shifacare.example",
    name: "Dr. Nadia Rehman",
    role: "doctor",
    doctor_id: "nadia",
  },
  {
    id: "kashif",
    email: "kashif@shifacare.example",
    name: "Dr. Kashif Mir",
    role: "doctor",
    doctor_id: "kashif",
  },
  {
    id: "amna",
    email: "amna@shifacare.example",
    name: "Dr. Amna Farooq",
    role: "doctor",
    doctor_id: "amna",
  },
];

export const SEED_APPOINTMENTS: ReadonlyArray<{
  patient_id: string;
  doctor_id: string;
  date: string;
  time: string;
  reason: string;
}> = [
  {
    patient_id: "bilal",
    doctor_id: "nadia",
    date: "2026-12-17",
    time: "11:00",
    reason: "Routine consultation",
  },
  {
    patient_id: "usama",
    doctor_id: "kashif",
    date: "2026-12-16",
    time: "16:00",
    reason: "Dental checkup",
  },
  {
    patient_id: "rabia",
    doctor_id: "amna",
    date: "2026-12-17",
    time: "11:00",
    reason: "For her child",
  },
];

export async function ensureSchema() {
  const sql = getSql();

  await sql`
    CREATE TABLE IF NOT EXISTS doctors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      working_days TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('patient', 'reception', 'doctor')),
      doctor_id TEXT REFERENCES doctors(id),
      password_hash TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS appointments (
      id SERIAL PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'BOOKED' CHECK (status IN ('BOOKED', 'CANCELLED')),
      reason TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS appointments_booked_slot_idx
    ON appointments (doctor_id, date, time)
    WHERE status = 'BOOKED'
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS change_log (
      id SERIAL PRIMARY KEY,
      appointment_id INTEGER REFERENCES appointments(id) ON DELETE CASCADE,
      patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      action TEXT NOT NULL CHECK (action IN ('book', 'reschedule', 'cancel')),
      summary TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      meta JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS drafts (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS pending (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('book', 'reschedule', 'cancel')),
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      appointment_id INTEGER REFERENCES appointments(id) ON DELETE CASCADE,
      date TEXT NOT NULL DEFAULT '',
      time TEXT NOT NULL DEFAULT '',
      old_doctor_id TEXT,
      old_date TEXT,
      old_time TEXT,
      reason TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export async function resetDemoData() {
  const sql = getSql();

  await sql`DELETE FROM pending`;
  await sql`DELETE FROM drafts`;
  await sql`DELETE FROM messages`;
  await sql`DELETE FROM change_log`;
  await sql`DELETE FROM appointments`;

  for (const appt of SEED_APPOINTMENTS) {
    await sql`
      INSERT INTO appointments (patient_id, doctor_id, date, time, status, reason)
      VALUES (${appt.patient_id}, ${appt.doctor_id}, ${appt.date}, ${appt.time}, 'BOOKED', ${appt.reason})
    `;
  }
}

export async function seedAll() {
  const sql = getSql();
  await ensureSchema();

  for (const doc of SEED_DOCTORS) {
    await sql`
      INSERT INTO doctors (id, name, specialty, working_days, start_time, end_time)
      VALUES (${doc.id}, ${doc.name}, ${doc.specialty}, ${doc.working_days}, ${doc.start_time}, ${doc.end_time})
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        specialty = EXCLUDED.specialty,
        working_days = EXCLUDED.working_days,
        start_time = EXCLUDED.start_time,
        end_time = EXCLUDED.end_time
    `;
  }

  const passwordHash = await bcrypt.hash("Demo123!", 10);

  for (const user of SEED_USERS) {
    await sql`
      INSERT INTO users (id, email, name, role, doctor_id, password_hash)
      VALUES (${user.id}, ${user.email}, ${user.name}, ${user.role}, ${user.doctor_id}, ${passwordHash})
      ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        name = EXCLUDED.name,
        role = EXCLUDED.role,
        doctor_id = EXCLUDED.doctor_id,
        password_hash = EXCLUDED.password_hash
    `;
  }

  await resetDemoData();
}
