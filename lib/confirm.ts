import type { SessionUser } from "./auth";
import { formatFullDateTime, formatShortDateTime } from "./clinic";
import { getSql } from "./db";
import {
  findNearestFreeSlots,
  getDoctorsMap,
  validateSlotRequest,
  type SlotOption,
} from "./slots";

export type ConfirmResult =
  | {
      ok: true;
      status: 200;
      dismissed?: boolean;
      action?: "book" | "reschedule" | "cancel";
      appointment?: Record<string, unknown>;
      message: string;
    }
  | {
      ok: false;
      status: 400 | 409;
      error: string;
      alternatives?: SlotOption[];
    };

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export async function markMessageResolved(
  userId: string,
  pendingId: number,
  outcome: "confirmed" | "cancelled"
) {
  const sql = getSql();
  await sql`
    UPDATE messages
    SET meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('resolved', ${outcome}::text)
    WHERE user_id = ${userId}
      AND meta->>'pendingId' = ${String(pendingId)}
  `;
}

export async function executePendingDecision(
  user: SessionUser,
  pendingId: number,
  decision: "confirm" | "dismiss",
  options?: { recordUserMessage?: string }
): Promise<ConfirmResult> {
  const sql = getSql();

  // Atomically delete the pending row owned by the session user to prevent double-clicks.
  const deleted = await sql`
    DELETE FROM pending
    WHERE id = ${pendingId} AND user_id = ${user.userId}
    RETURNING *
  `;

  if (deleted.length === 0) {
    return {
      ok: false,
      status: 409,
      error: "This confirmation request expired or was already processed.",
    };
  }

  const p = deleted[0] as {
    id: number;
    user_id: string;
    action: "book" | "reschedule" | "cancel";
    doctor_id: string;
    appointment_id: number | null;
    date: string;
    time: string;
    old_doctor_id: string | null;
    old_date: string | null;
    old_time: string | null;
    reason: string;
  };

  if (options?.recordUserMessage) {
    await sql`
      INSERT INTO messages (user_id, role, content)
      VALUES (${user.userId}, 'user', ${options.recordUserMessage})
    `;
  }

  if (decision === "dismiss") {
    await markMessageResolved(user.userId, pendingId, "cancelled");
    const msg = "Okay, I cancelled that request. Nothing was changed.";
    await sql`
      INSERT INTO messages (user_id, role, content)
      VALUES (${user.userId}, 'assistant', ${msg})
    `;
    return { ok: true, status: 200, dismissed: true, message: msg };
  }

  const doctors = await getDoctorsMap();
  const doctor = doctors.get(p.doctor_id);
  if (!doctor) {
    return { ok: false, status: 400, error: "Doctor not found." };
  }

  if (p.action === "book") {
    if (!p.date || !p.time) {
      return {
        ok: false,
        status: 400,
        error: "Missing date or time for booking.",
      };
    }

    const check = await validateSlotRequest(doctor, p.date, p.time);
    if (!check.ok) {
      const alternatives = await findNearestFreeSlots(doctor, p.date, p.time);
      await markMessageResolved(user.userId, pendingId, "cancelled");
      return { ok: false, status: 409, error: check.message, alternatives };
    }

    let created: Record<string, unknown>;
    try {
      const inserted = await sql`
        INSERT INTO appointments (patient_id, doctor_id, date, time, status, reason)
        VALUES (${user.userId}, ${doctor.id}, ${p.date}, ${p.time}, 'BOOKED', ${p.reason || ""})
        RETURNING *
      `;
      created = inserted[0] as Record<string, unknown>;
    } catch (err) {
      if (isUniqueViolation(err)) {
        const alternatives = await findNearestFreeSlots(doctor, p.date, p.time);
        await markMessageResolved(user.userId, pendingId, "cancelled");
        return {
          ok: false,
          status: 409,
          error: "Slot just taken. Please pick another available time.",
          alternatives,
        };
      }
      throw err;
    }

    const summary = `Booked ${doctor.name} for ${formatShortDateTime(p.date, p.time)} by patient`;
    await sql`
      INSERT INTO change_log (
        appointment_id, patient_id, doctor_id, action, summary, actor_role
      )
      VALUES (
        ${created.id as number}, ${user.userId}, ${doctor.id}, 'book', ${summary}, 'patient'
      )
    `;

    await sql`DELETE FROM drafts WHERE user_id = ${user.userId}`;
    await markMessageResolved(user.userId, pendingId, "confirmed");

    const confirmMsg = `Confirmed! Your appointment with ${doctor.name} (${doctor.specialty}) is booked for ${formatFullDateTime(p.date, p.time)}.`;
    await sql`
      INSERT INTO messages (user_id, role, content)
      VALUES (${user.userId}, 'assistant', ${confirmMsg})
    `;

    return {
      ok: true,
      status: 200,
      action: "book",
      appointment: created,
      message: confirmMsg,
    };
  }

  if (p.action === "reschedule") {
    if (!p.appointment_id || !p.date || !p.time) {
      return {
        ok: false,
        status: 400,
        error: "Missing appointment details for reschedule.",
      };
    }

    const existingRows = await sql`
      SELECT id, doctor_id, date, time, status
      FROM appointments
      WHERE id = ${p.appointment_id}
        AND patient_id = ${user.userId}
        AND status = 'BOOKED'
      LIMIT 1
    `;

    if (existingRows.length === 0) {
      await markMessageResolved(user.userId, pendingId, "cancelled");
      return {
        ok: false,
        status: 409,
        error: "Appointment not found or already cancelled.",
      };
    }

    const existing = existingRows[0] as {
      id: number;
      doctor_id: string;
      date: string;
      time: string;
    };

    if (
      existing.doctor_id === doctor.id &&
      existing.date === p.date &&
      existing.time === p.time
    ) {
      await markMessageResolved(user.userId, pendingId, "cancelled");
      return {
        ok: false,
        status: 409,
        error: "That is already your current appointment time.",
      };
    }

    const check = await validateSlotRequest(
      doctor,
      p.date,
      p.time,
      existing.id
    );
    if (!check.ok) {
      const alternatives = await findNearestFreeSlots(
        doctor,
        p.date,
        p.time,
        existing.id
      );
      await markMessageResolved(user.userId, pendingId, "cancelled");
      return { ok: false, status: 409, error: check.message, alternatives };
    }

    let updated: Record<string, unknown>;
    try {
      const rows = await sql`
        UPDATE appointments
        SET doctor_id = ${doctor.id}, date = ${p.date}, time = ${p.time}, updated_at = NOW()
        WHERE id = ${existing.id}
          AND patient_id = ${user.userId}
          AND status = 'BOOKED'
        RETURNING *
      `;
      if (rows.length === 0) {
        await markMessageResolved(user.userId, pendingId, "cancelled");
        return {
          ok: false,
          status: 409,
          error:
            "Appointment could not be rescheduled because it is no longer booked.",
        };
      }
      updated = rows[0] as Record<string, unknown>;
    } catch (err) {
      if (isUniqueViolation(err)) {
        const alternatives = await findNearestFreeSlots(
          doctor,
          p.date,
          p.time,
          existing.id
        );
        await markMessageResolved(user.userId, pendingId, "cancelled");
        return {
          ok: false,
          status: 409,
          error: "Slot just taken. Please pick another available time.",
          alternatives,
        };
      }
      throw err;
    }

    const summary = `Rescheduled from ${formatShortDateTime(existing.date, existing.time)} to ${formatShortDateTime(p.date, p.time)} by patient`;
    await sql`
      INSERT INTO change_log (
        appointment_id, patient_id, doctor_id, action, summary, actor_role
      )
      VALUES (
        ${existing.id}, ${user.userId}, ${doctor.id}, 'reschedule', ${summary}, 'patient'
      )
    `;

    await sql`DELETE FROM drafts WHERE user_id = ${user.userId}`;
    await markMessageResolved(user.userId, pendingId, "confirmed");

    const confirmMsg = `Confirmed! Your appointment with ${doctor.name} has been rescheduled from ${formatFullDateTime(existing.date, existing.time)} to ${formatFullDateTime(p.date, p.time)}.`;
    await sql`
      INSERT INTO messages (user_id, role, content)
      VALUES (${user.userId}, 'assistant', ${confirmMsg})
    `;

    return {
      ok: true,
      status: 200,
      action: "reschedule",
      appointment: updated,
      message: confirmMsg,
    };
  }

  // action === "cancel"
  if (!p.appointment_id) {
    return {
      ok: false,
      status: 400,
      error: "Missing appointment ID to cancel.",
    };
  }

  const cancelledRows = await sql`
    UPDATE appointments
    SET status = 'CANCELLED', updated_at = NOW()
    WHERE id = ${p.appointment_id}
      AND patient_id = ${user.userId}
      AND status = 'BOOKED'
    RETURNING *
  `;

  if (cancelledRows.length === 0) {
    await markMessageResolved(user.userId, pendingId, "cancelled");
    return {
      ok: false,
      status: 409,
      error: "Appointment was already cancelled or not found.",
    };
  }

  const cancelled = cancelledRows[0] as {
    id: number;
    doctor_id: string;
    date: string;
    time: string;
  };
  const cancelledDoctor = doctors.get(cancelled.doctor_id) ?? doctor;

  const summary = `Cancelled ${formatShortDateTime(cancelled.date, cancelled.time)} (${cancelledDoctor.name}) by patient`;
  await sql`
    INSERT INTO change_log (
      appointment_id, patient_id, doctor_id, action, summary, actor_role
    )
    VALUES (
      ${cancelled.id}, ${user.userId}, ${cancelled.doctor_id}, 'cancel', ${summary}, 'patient'
    )
  `;

  await sql`DELETE FROM drafts WHERE user_id = ${user.userId}`;
  await markMessageResolved(user.userId, pendingId, "confirmed");

  const confirmMsg = `Confirmed! Your appointment with ${cancelledDoctor.name} on ${formatFullDateTime(cancelled.date, cancelled.time)} has been cancelled and the slot is now free.`;
  await sql`
    INSERT INTO messages (user_id, role, content)
    VALUES (${user.userId}, 'assistant', ${confirmMsg})
  `;

  return {
    ok: true,
    status: 200,
    action: "cancel",
    appointment: cancelled,
    message: confirmMsg,
  };
}
