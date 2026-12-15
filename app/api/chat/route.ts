import { NextResponse } from "next/server";
import {
  extractIntentWithGroq,
  type AiIntentResult,
  type ChatDraft,
  type PatientAppointmentSummary,
} from "@/lib/ai";
import { getSessionUser, type SessionUser } from "@/lib/auth";
import {
  formatFullDate,
  formatFullDateTime,
  formatShortDateTime,
} from "@/lib/clinic";
import { executePendingDecision, markMessageResolved } from "@/lib/confirm";
import { getSql } from "@/lib/db";
import {
  checkDateForDoctor,
  findNearestFreeSlots,
  formatWorkingDays,
  getDoctorsMap,
  getFreeSlotsForDate,
  validateSlotRequest,
  type DoctorRecord,
  type SlotOption,
} from "@/lib/slots";

const EMERGENCY_RE =
  /\b(chest pain|can'?t breathe|cannot breathe|saans|unconscious|behosh|heart attack|not breathing|difficulty breathing)\b/i;

const YES_RE =
  /^(yes|y|yeah|yep|yup|ok|okay|haan|han|hanji|ji|confirm|kar do|kardo|book it|confirm it|theek hai|thik hai|sure|please confirm)$/i;

const NO_RE =
  /^(no|n|nope|nahi|nahin|na|cancel|leave it|drop it|rehne do|mat karo|don'?t|dont)$/i;

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "patient") {
      return NextResponse.json(
        { error: "Chat is only available for patients." },
        { status: 403 }
      );
    }

    const sql = getSql();
    const messages = await sql`
      SELECT id, role, content, meta, created_at
      FROM messages
      WHERE user_id = ${user.userId}
      ORDER BY created_at ASC, id ASC
    `;

    const pendingRows = await sql`
      SELECT id, action, doctor_id, appointment_id, date, time, old_doctor_id, old_date, old_time, reason
      FROM pending
      WHERE user_id = ${user.userId}
      ORDER BY id DESC
      LIMIT 1
    `;

    return NextResponse.json({
      messages,
      pending: pendingRows[0] ?? null,
    });
  } catch (err) {
    console.error("Chat GET error:", err);
    return NextResponse.json(
      { error: "Failed to load chat history." },
      { status: 500 }
    );
  }
}

async function saveExchange(
  userId: string,
  userMessage: string,
  assistantContent: string,
  meta: Record<string, unknown> | null = null
) {
  const sql = getSql();
  await sql`
    INSERT INTO messages (user_id, role, content)
    VALUES (${userId}, 'user', ${userMessage})
  `;
  const rows = await sql`
    INSERT INTO messages (user_id, role, content, meta)
    VALUES (${userId}, 'assistant', ${assistantContent}, ${meta ? JSON.stringify(meta) : null}::jsonb)
    RETURNING id, role, content, meta, created_at
  `;
  return rows[0];
}

async function saveDraft(userId: string, draft: ChatDraft) {
  const sql = getSql();
  await sql`
    INSERT INTO drafts (user_id, data, updated_at)
    VALUES (${userId}, ${JSON.stringify(draft)}::jsonb, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      data = EXCLUDED.data,
      updated_at = NOW()
  `;
}

async function clearDraft(userId: string) {
  const sql = getSql();
  await sql`DELETE FROM drafts WHERE user_id = ${userId}`;
}

function formatDoctorsSummary(doctors: DoctorRecord[]): string {
  return doctors
    .map(
      (d) =>
        `• ${d.name} (${d.specialty}) — ${formatWorkingDays(d.working_days)}, ${d.start_time}–${d.end_time}`
    )
    .join("\n");
}

function formatAppointmentsList(
  appointments: PatientAppointmentSummary[]
): string {
  if (appointments.length === 0) {
    return "You currently have no booked appointments.";
  }
  return appointments
    .map(
      (a, idx) =>
        `${idx + 1}. ${a.doctor_name} — ${formatFullDateTime(a.date, a.time)}`
    )
    .join("\n");
}

function buildStreamResponse(
  handler: (send: (payload: Record<string, unknown>) => void) => Promise<void>
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
      };
      try {
        await handler(send);
      } catch (err) {
        console.error("Chat stream error:", err);
        send({
          type: "error",
          error:
            err instanceof Error
              ? err.message
              : "Something went wrong while processing your message.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

async function createPendingConfirmExchange(
  user: SessionUser,
  userMessage: string,
  params: {
    action: "book" | "reschedule" | "cancel";
    doctor: DoctorRecord;
    date: string;
    time: string;
    reason?: string;
    appointmentId?: number | null;
    oldDoctor?: DoctorRecord | null;
    oldDate?: string | null;
    oldTime?: string | null;
  }
) {
  const sql = getSql();
  await sql`DELETE FROM pending WHERE user_id = ${user.userId}`;

  const inserted = await sql`
    INSERT INTO pending (
      user_id, action, doctor_id, appointment_id, date, time,
      old_doctor_id, old_date, old_time, reason
    )
    VALUES (
      ${user.userId},
      ${params.action},
      ${params.doctor.id},
      ${params.appointmentId ?? null},
      ${params.date},
      ${params.time},
      ${params.oldDoctor?.id ?? null},
      ${params.oldDate ?? null},
      ${params.oldTime ?? null},
      ${params.reason ?? ""}
    )
    RETURNING id
  `;

  const pendingId = inserted[0].id as number;
  await clearDraft(user.userId);

  let text = "";
  if (params.action === "book") {
    text = `Great news — ${params.doctor.name} (${params.doctor.specialty}) is available on ${formatFullDateTime(params.date, params.time)}. Press Confirm to book your appointment.`;
  } else if (params.action === "reschedule") {
    const oldLabel =
      params.oldDate && params.oldTime
        ? formatFullDateTime(params.oldDate, params.oldTime)
        : "your current slot";
    text = `${params.doctor.name} is available on ${formatFullDateTime(params.date, params.time)}. Press Confirm to reschedule from ${oldLabel} to ${formatFullDateTime(params.date, params.time)}.`;
  } else {
    text = `Please confirm if you want to cancel your appointment with ${params.doctor.name} on ${formatFullDateTime(params.date, params.time)}.`;
  }

  const meta: Record<string, unknown> = {
    kind: "confirm",
    pendingId,
    action: params.action,
    doctorId: params.doctor.id,
    doctorName: params.doctor.name,
    specialty: params.doctor.specialty,
    date: params.date,
    time: params.time,
    newLabel: formatFullDateTime(params.date, params.time),
    resolved: null,
  };

  if (params.oldDate && params.oldTime) {
    meta.oldDoctorName = params.oldDoctor?.name ?? params.doctor.name;
    meta.oldDate = params.oldDate;
    meta.oldTime = params.oldTime;
    meta.oldLabel = formatFullDateTime(params.oldDate, params.oldTime);
  }

  const saved = await saveExchange(user.userId, userMessage, text, meta);
  return { saved, pendingId };
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "patient") {
    return NextResponse.json(
      { error: "Only patients can use the booking chat." },
      { status: 403 }
    );
  }

  let body: {
    message?: unknown;
    slot?: { doctorId?: string; date?: string; time?: string };
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawMessage =
    typeof body?.message === "string" ? body.message.trim() : "";
  const clickedSlot =
    body?.slot &&
    typeof body.slot.date === "string" &&
    typeof body.slot.time === "string"
      ? {
          doctorId:
            typeof body.slot.doctorId === "string" ? body.slot.doctorId : null,
          date: body.slot.date,
          time: body.slot.time,
        }
      : null;

  if (!rawMessage) {
    return NextResponse.json(
      { error: "Please enter a message." },
      { status: 400 }
    );
  }

  return buildStreamResponse(async (send) => {
    const sql = getSql();
    send({ type: "status", text: "Understanding your request..." });

    // 1. Emergency words ALWAYS checked first. No booking.
    if (EMERGENCY_RE.test(rawMessage)) {
      const oldPending = await sql`
        DELETE FROM pending WHERE user_id = ${user.userId} RETURNING id
      `;
      for (const p of oldPending) {
        await markMessageResolved(user.userId, p.id as number, "cancelled");
      }
      await clearDraft(user.userId);

      const emergencyText =
        "This sounds like an urgent medical emergency. Please call 1122 or go to the nearest emergency room right now. I cannot book a routine clinic appointment for an emergency.";
      const saved = await saveExchange(user.userId, rawMessage, emergencyText, {
        kind: "emergency",
      });
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // 2. Check existing pending item.
    const pendingRows = await sql`
      SELECT id, action, doctor_id, appointment_id, date, time
      FROM pending
      WHERE user_id = ${user.userId}
      ORDER BY id DESC
      LIMIT 1
    `;

    if (pendingRows.length > 0 && !clickedSlot) {
      const pending = pendingRows[0] as {
        id: number;
        action: string;
        doctor_id: string;
      };
      const normalized = rawMessage
        .toLowerCase()
        .replace(/[.!?]+$/g, "")
        .trim();

      if (YES_RE.test(normalized)) {
        send({ type: "status", text: "Confirming your appointment..." });
        const result = await executePendingDecision(
          user,
          pending.id,
          "confirm",
          { recordUserMessage: rawMessage }
        );
        if (!result.ok) {
          if (result.alternatives && result.alternatives.length > 0) {
            const altText = `${result.error} Please choose another available slot:`;
            const altMsg = await sql`
              INSERT INTO messages (user_id, role, content, meta)
              VALUES (
                ${user.userId},
                'assistant',
                ${altText},
                ${JSON.stringify({ kind: "slots", slots: result.alternatives })}::jsonb
              )
              RETURNING id, role, content, meta, created_at
            `;
            send({
              type: "done",
              message: altMsg[0],
              pending: null,
              refreshAppointments: false,
            });
            return;
          }
          send({ type: "error", error: result.error });
          return;
        }

        const latest = await sql`
          SELECT id, role, content, meta, created_at
          FROM messages
          WHERE user_id = ${user.userId}
          ORDER BY id DESC
          LIMIT 1
        `;
        send({
          type: "done",
          message: latest[0],
          pending: null,
          refreshAppointments: true,
        });
        return;
      }

      if (NO_RE.test(normalized)) {
        const result = await executePendingDecision(
          user,
          pending.id,
          "dismiss",
          { recordUserMessage: rawMessage }
        );
        if (!result.ok) {
          send({ type: "error", error: result.error });
          return;
        }
        const latest = await sql`
          SELECT id, role, content, meta, created_at
          FROM messages
          WHERE user_id = ${user.userId}
          ORDER BY id DESC
          LIMIT 1
        `;
        send({
          type: "done",
          message: latest[0],
          pending: null,
          refreshAppointments: false,
        });
        return;
      }

      // Any other message drops the old pending item.
      await sql`DELETE FROM pending WHERE id = ${pending.id} AND user_id = ${user.userId}`;
      await markMessageResolved(user.userId, pending.id, "cancelled");
    }

    // Load doctors, patient's own booked appointments, and draft.
    const doctorsMap = await getDoctorsMap();
    const doctorsList = Array.from(doctorsMap.values());

    const apptRows = await sql`
      SELECT a.id, a.doctor_id, d.name AS doctor_name, a.date, a.time, a.reason
      FROM appointments a
      JOIN doctors d ON d.id = a.doctor_id
      WHERE a.patient_id = ${user.userId}
        AND a.status = 'BOOKED'
      ORDER BY a.date ASC, a.time ASC
    `;
    const patientAppointments = apptRows as PatientAppointmentSummary[];

    const draftRows = await sql`
      SELECT data FROM drafts WHERE user_id = ${user.userId} LIMIT 1
    `;
    const draft = (draftRows[0]?.data as ChatDraft | undefined) ?? null;

    // 3. Extract AI intent (or use clicked slot directly).
    let ai: AiIntentResult;
    if (clickedSlot) {
      ai = {
        intent: "followup",
        doctor: clickedSlot.doctorId ?? draft?.doctorId ?? null,
        appointment_id: draft?.appointmentId ?? null,
        date: clickedSlot.date,
        time: clickedSlot.time,
        reason: draft?.reason ?? null,
      };
    } else {
      try {
        ai = await extractIntentWithGroq(
          rawMessage,
          doctorsList,
          patientAppointments,
          draft
        );
      } catch (aiErr) {
        console.error("Groq AI error:", aiErr);
        send({
          type: "error",
          error:
            "Sorry, the AI assistant could not process your request right now. No changes were made — please try again.",
        });
        return;
      }
    }

    // Handle AI-detected emergency / privacy / medical / info intents.
    if (ai.intent === "emergency") {
      await clearDraft(user.userId);
      const emergencyText =
        "This sounds like an urgent medical emergency. Please call 1122 or go to the nearest emergency room right now. I cannot book a routine clinic appointment for an emergency.";
      const saved = await saveExchange(user.userId, rawMessage, emergencyText, {
        kind: "emergency",
      });
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // 7. Privacy requests: refuse, show only own appointments.
    if (ai.intent === "privacy") {
      send({ type: "status", text: "Checking your own appointments..." });
      const ownList = formatAppointmentsList(patientAppointments);
      const text = `For patient privacy, I cannot share other patients' details or a doctor's patient list. I can only show your own appointments:\n${ownList}`;
      const saved = await saveExchange(user.userId, rawMessage, text);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    if (ai.intent === "medical") {
      const text =
        "I cannot provide medical diagnoses, medicine names, or dosages. Please consult a doctor at ShifaCare Family Clinic — tell me if you would like to book an appointment.";
      const saved = await saveExchange(user.userId, rawMessage, text);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    if (ai.intent === "my_appointments") {
      send({ type: "status", text: "Loading your appointments..." });
      const text =
        patientAppointments.length === 0
          ? "You don't have any booked appointments right now."
          : `Here are your booked appointments:\n${formatAppointmentsList(patientAppointments)}`;
      const saved = await saveExchange(user.userId, rawMessage, text);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    if (ai.intent === "list_doctors") {
      const text = `Here are our doctors at ShifaCare Family Clinic:\n${formatDoctorsSummary(doctorsList)}`;
      const saved = await saveExchange(user.userId, rawMessage, text);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // 4. Merge with saved draft so "11:30 is fine" works.
    let action: "book" | "reschedule" | "cancel" | "availability";
    if (
      ai.intent === "book" ||
      ai.intent === "reschedule" ||
      ai.intent === "cancel" ||
      ai.intent === "availability"
    ) {
      action = ai.intent;
    } else if (
      (ai.intent === "followup" ||
        (ai.intent === "other" && (ai.date || ai.time || ai.doctor))) &&
      draft?.action
    ) {
      action = draft.action;
    } else {
      const helpText =
        "I can help you book, reschedule, or cancel an appointment, or check doctor availability at ShifaCare Family Clinic. For example: \"Book Dr. Nadia on Friday at 11\" or \"Move my appointment to Friday\".";
      const saved = await saveExchange(user.userId, rawMessage, helpText);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // 5. Resolve target appointment for reschedule / cancel.
    let targetAppointment: PatientAppointmentSummary | null = null;
    if (action === "reschedule" || action === "cancel") {
      if (patientAppointments.length === 0) {
        await clearDraft(user.userId);
        const text =
          action === "cancel"
            ? "You don't have any booked appointments to cancel."
            : "You don't have any booked appointments to reschedule. Would you like to book a new appointment?";
        const saved = await saveExchange(user.userId, rawMessage, text);
        send({
          type: "done",
          message: saved,
          pending: null,
          refreshAppointments: false,
        });
        return;
      }

      if (patientAppointments.length === 1) {
        targetAppointment = patientAppointments[0];
      } else {
        const requestedApptId = ai.appointment_id ?? draft?.appointmentId ?? null;
        if (requestedApptId) {
          targetAppointment =
            patientAppointments.find((a) => a.id === requestedApptId) ?? null;
        }
        if (!targetAppointment && ai.doctor) {
          const matches = patientAppointments.filter(
            (a) => a.doctor_id === ai.doctor
          );
          if (matches.length === 1) {
            targetAppointment = matches[0];
          }
        }
        if (!targetAppointment) {
          await saveDraft(user.userId, {
            action,
            doctorId: ai.doctor ?? draft?.doctorId ?? null,
            date: ai.date ?? draft?.date ?? null,
            time: ai.time ?? draft?.time ?? null,
          });
          const text = `You have ${patientAppointments.length} booked appointments. Which one would you like to ${action}?\n${formatAppointmentsList(patientAppointments)}`;
          const saved = await saveExchange(user.userId, rawMessage, text);
          send({
            type: "done",
            message: saved,
            pending: null,
            refreshAppointments: false,
          });
          return;
        }
      }
    }

    // Resolve doctor: reschedule keeps the doctor unless changed.
    let doctorId: string | null = null;
    if (action === "cancel" && targetAppointment) {
      doctorId = targetAppointment.doctor_id;
    } else if (action === "reschedule" && targetAppointment) {
      doctorId = ai.doctor ?? draft?.doctorId ?? targetAppointment.doctor_id;
    } else {
      doctorId = ai.doctor ?? draft?.doctorId ?? null;
    }

    const doctor = doctorId ? doctorsMap.get(doctorId) ?? null : null;

    // Resolve time (including "same" and draft merge).
    let resolvedTime: string | null = null;
    if (ai.time === "same") {
      resolvedTime =
        targetAppointment?.time ??
        (patientAppointments.length === 1 ? patientAppointments[0].time : null);
    } else if (ai.time) {
      resolvedTime = ai.time;
    } else if (!ai.date && !draft?.offeredSlots?.length && draft?.time) {
      resolvedTime = draft.time;
    }

    // Resolve date: if time matches an offered slot, use that slot's date.
    let resolvedDate: string | null = ai.date ?? null;
    if (!resolvedDate && resolvedTime && draft?.offeredSlots?.length) {
      const sameDateMatch = draft.date
        ? draft.offeredSlots.find(
            (s) => s.time === resolvedTime && s.date === draft.date
          )
        : undefined;
      const anyMatch =
        sameDateMatch ??
        draft.offeredSlots.find((s) => s.time === resolvedTime);
      if (anyMatch) {
        resolvedDate = anyMatch.date;
      }
    }
    if (
      !resolvedDate &&
      draft?.date &&
      (ai.intent === "followup" || !ai.doctor || ai.doctor === draft.doctorId)
    ) {
      resolvedDate = draft.date;
    }

    // Cancel flow: create pending cancel confirmation immediately.
    if (action === "cancel" && targetAppointment && doctor) {
      send({
        type: "status",
        text: `Preparing cancellation for ${formatShortDateTime(targetAppointment.date, targetAppointment.time)}...`,
      });
      const { saved } = await createPendingConfirmExchange(user, rawMessage, {
        action: "cancel",
        doctor,
        date: targetAppointment.date,
        time: targetAppointment.time,
        appointmentId: targetAppointment.id,
        oldDoctor: doctor,
        oldDate: targetAppointment.date,
        oldTime: targetAppointment.time,
        reason: targetAppointment.reason,
      });
      send({
        type: "done",
        message: saved,
        refreshAppointments: false,
      });
      return;
    }

    // Missing doctor for book / availability.
    if (!doctor) {
      await saveDraft(user.userId, {
        action,
        date: resolvedDate,
        time: resolvedTime,
        reason: ai.reason ?? draft?.reason ?? null,
      });
      const text = `Which doctor would you like to see?\n${formatDoctorsSummary(doctorsList)}`;
      const saved = await saveExchange(user.userId, rawMessage, text);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // Stream specific loading status now that doctor (and maybe date) are known.
    if (resolvedDate) {
      send({
        type: "status",
        text: `Checking ${doctor.name}'s availability on ${formatFullDate(resolvedDate)}...`,
      });
    } else {
      send({
        type: "status",
        text: `Checking ${doctor.name}'s schedule...`,
      });
    }

    // Missing date -> ask which date + show nearest free slots as helpful options.
    if (!resolvedDate) {
      const nearest = await findNearestFreeSlots(
        doctor,
        null,
        resolvedTime,
        targetAppointment?.id
      );
      await saveDraft(user.userId, {
        action,
        doctorId: doctor.id,
        appointmentId: targetAppointment?.id ?? null,
        time: resolvedTime,
        reason: ai.reason ?? draft?.reason ?? null,
        offeredSlots: nearest,
      });
      const text = `Which date would you like with ${doctor.name} (${doctor.specialty}, ${formatWorkingDays(doctor.working_days)} ${doctor.start_time}–${doctor.end_time})? Here are the earliest available slots:`;
      const saved = await saveExchange(user.userId, rawMessage, text, {
        kind: "slots",
        slots: nearest,
      });
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // Missing time -> check date and show free slots for that date (or nearest if unavailable).
    if (!resolvedTime) {
      const dateCheck = checkDateForDoctor(doctor, resolvedDate);
      if (!dateCheck.ok) {
        const nearest = await findNearestFreeSlots(
          doctor,
          resolvedDate,
          null,
          targetAppointment?.id
        );
        await saveDraft(user.userId, {
          action,
          doctorId: doctor.id,
          appointmentId: targetAppointment?.id ?? null,
          reason: ai.reason ?? draft?.reason ?? null,
          offeredSlots: nearest,
        });
        const text = `${dateCheck.message} Here are ${doctor.name}'s nearest available slots:`;
        const saved = await saveExchange(user.userId, rawMessage, text, {
          kind: "slots",
          slots: nearest,
        });
        send({
          type: "done",
          message: saved,
          pending: null,
          refreshAppointments: false,
        });
        return;
      }

      const freeTimes = await getFreeSlotsForDate(
        doctor,
        resolvedDate,
        targetAppointment?.id
      );
      if (freeTimes.length === 0) {
        const nearest = await findNearestFreeSlots(
          doctor,
          resolvedDate,
          null,
          targetAppointment?.id
        );
        await saveDraft(user.userId, {
          action,
          doctorId: doctor.id,
          appointmentId: targetAppointment?.id ?? null,
          reason: ai.reason ?? draft?.reason ?? null,
          offeredSlots: nearest,
        });
        const text = `${doctor.name} has no free slots left on ${formatFullDate(resolvedDate)}. Here are the nearest available slots:`;
        const saved = await saveExchange(user.userId, rawMessage, text, {
          kind: "slots",
          slots: nearest,
        });
        send({
          type: "done",
          message: saved,
          pending: null,
          refreshAppointments: false,
        });
        return;
      }

      const daySlots: SlotOption[] = freeTimes.map((t) => ({
        date: resolvedDate,
        time: t,
        doctorId: doctor.id,
        doctorName: doctor.name,
        label: formatFullDateTime(resolvedDate, t),
        shortLabel: formatShortDateTime(resolvedDate, t),
      }));

      await saveDraft(user.userId, {
        action,
        doctorId: doctor.id,
        appointmentId: targetAppointment?.id ?? null,
        date: resolvedDate,
        reason: ai.reason ?? draft?.reason ?? null,
        offeredSlots: daySlots,
      });

      const text = `${doctor.name} has these free slots on ${formatFullDate(resolvedDate)}. Choose one to continue:`;
      const saved = await saveExchange(user.userId, rawMessage, text, {
        kind: "slots",
        slots: daySlots,
      });
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // 6. Both date & time are known — check DB rules!
    if (
      action === "reschedule" &&
      targetAppointment &&
      targetAppointment.doctor_id === doctor.id &&
      targetAppointment.date === resolvedDate &&
      targetAppointment.time === resolvedTime
    ) {
      const text = `Your appointment with ${doctor.name} is already at ${formatFullDateTime(resolvedDate, resolvedTime)}. Please choose a different date or time.`;
      const saved = await saveExchange(user.userId, rawMessage, text);
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    const slotCheck = await validateSlotRequest(
      doctor,
      resolvedDate,
      resolvedTime,
      targetAppointment?.id
    );

    if (!slotCheck.ok) {
      const nearest = await findNearestFreeSlots(
        doctor,
        resolvedDate,
        resolvedTime,
        targetAppointment?.id
      );
      await saveDraft(user.userId, {
        action,
        doctorId: doctor.id,
        appointmentId: targetAppointment?.id ?? null,
        date: slotCheck.reasonCode === "taken" ? resolvedDate : null,
        reason: ai.reason ?? draft?.reason ?? null,
        offeredSlots: nearest,
      });
      const text = `${slotCheck.message} Here are the nearest available slots:`;
      const saved = await saveExchange(user.userId, rawMessage, text, {
        kind: "slots",
        slots: nearest,
      });
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // Slot is free!
    if (action === "availability") {
      const slotOption: SlotOption = {
        date: resolvedDate,
        time: resolvedTime,
        doctorId: doctor.id,
        doctorName: doctor.name,
        label: formatFullDateTime(resolvedDate, resolvedTime),
        shortLabel: formatShortDateTime(resolvedDate, resolvedTime),
      };
      await saveDraft(user.userId, {
        action: "book",
        doctorId: doctor.id,
        date: resolvedDate,
        offeredSlots: [slotOption],
      });
      const text = `Yes, ${doctor.name} (${doctor.specialty}) is available on ${formatFullDateTime(resolvedDate, resolvedTime)}. Would you like to book this slot?`;
      const saved = await saveExchange(user.userId, rawMessage, text, {
        kind: "slots",
        slots: [slotOption],
      });
      send({
        type: "done",
        message: saved,
        pending: null,
        refreshAppointments: false,
      });
      return;
    }

    // Create pending booking or reschedule confirmation card.
    const oldDoctor = targetAppointment
      ? doctorsMap.get(targetAppointment.doctor_id) ?? doctor
      : null;

    const { saved } = await createPendingConfirmExchange(user, rawMessage, {
      action,
      doctor,
      date: resolvedDate,
      time: resolvedTime,
      reason: ai.reason ?? draft?.reason ?? targetAppointment?.reason ?? "",
      appointmentId: targetAppointment?.id ?? null,
      oldDoctor,
      oldDate: targetAppointment?.date ?? null,
      oldTime: targetAppointment?.time ?? null,
    });

    send({
      type: "done",
      message: saved,
      refreshAppointments: false,
    });
  });
}
