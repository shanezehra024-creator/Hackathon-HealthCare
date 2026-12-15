import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getClinicToday } from "@/lib/clinic";
import { getSql } from "@/lib/db";
import { parseWorkingDays } from "@/lib/slots";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getSql();
    const rawDoctors = await sql`
      SELECT id, name, specialty, working_days, start_time, end_time
      FROM doctors
      ORDER BY id
    `;
    const doctors = rawDoctors.map((d) => ({
      id: d.id as string,
      name: d.name as string,
      specialty: d.specialty as string,
      working_days: parseWorkingDays(d.working_days),
      start_time: d.start_time as string,
      end_time: d.end_time as string,
    }));

    const clinicToday = getClinicToday();

    if (user.role === "patient") {
      const appointments = await sql`
        SELECT
          a.id, a.patient_id, a.doctor_id, a.date, a.time, a.status, a.reason,
          a.created_at, a.updated_at,
          d.name AS doctor_name, d.specialty AS doctor_specialty
        FROM appointments a
        JOIN doctors d ON d.id = a.doctor_id
        WHERE a.patient_id = ${user.userId}
        ORDER BY
          CASE WHEN a.status = 'BOOKED' THEN 0 ELSE 1 END,
          a.date ASC,
          a.time ASC
      `;

      return NextResponse.json({
        role: "patient",
        clinicToday,
        doctors,
        appointments,
      });
    }

    if (user.role === "doctor") {
      if (!user.doctorId) {
        return NextResponse.json(
          { error: "Doctor profile is missing." },
          { status: 403 }
        );
      }

      const appointments = await sql`
        SELECT
          a.id, a.doctor_id, a.date, a.time, a.status, a.reason,
          u.name AS patient_name
        FROM appointments a
        JOIN users u ON u.id = a.patient_id
        WHERE a.doctor_id = ${user.doctorId}
        ORDER BY
          CASE WHEN a.status = 'BOOKED' THEN 0 ELSE 1 END,
          a.date ASC,
          a.time ASC
      `;

      return NextResponse.json({
        role: "doctor",
        clinicToday,
        doctor: doctors.find((d) => d.id === user.doctorId) ?? null,
        appointments,
      });
    }

    // Reception sees all appointments + filters + change history
    const { searchParams } = new URL(request.url);
    const doctorFilter = searchParams.get("doctor")?.trim() || null;
    const dateFilter = searchParams.get("date")?.trim() || null;

    const appointments = await sql`
      SELECT
        a.id, a.patient_id, a.doctor_id, a.date, a.time, a.status, a.reason,
        a.created_at, a.updated_at,
        u.name AS patient_name, u.email AS patient_email,
        d.name AS doctor_name, d.specialty AS doctor_specialty
      FROM appointments a
      JOIN users u ON u.id = a.patient_id
      JOIN doctors d ON d.id = a.doctor_id
      WHERE (${doctorFilter}::text IS NULL OR a.doctor_id = ${doctorFilter}::text)
        AND (${dateFilter}::text IS NULL OR a.date = ${dateFilter}::text)
      ORDER BY
        CASE WHEN a.status = 'BOOKED' THEN 0 ELSE 1 END,
        a.date ASC,
        a.time ASC
    `;

    const changeLog = await sql`
      SELECT
        c.id, c.appointment_id, c.action, c.summary, c.actor_role, c.created_at,
        p.name AS patient_name,
        d.name AS doctor_name
      FROM change_log c
      JOIN users p ON p.id = c.patient_id
      JOIN doctors d ON d.id = c.doctor_id
      ORDER BY c.created_at DESC, c.id DESC
      LIMIT 50
    `;

    return NextResponse.json({
      role: "reception",
      clinicToday,
      doctors,
      appointments,
      changeLog,
    });
  } catch (err) {
    console.error("Appointments GET error:", err);
    return NextResponse.json(
      { error: "Failed to load appointments." },
      { status: 500 }
    );
  }
}
