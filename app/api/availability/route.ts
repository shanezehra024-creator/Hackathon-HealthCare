import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  checkDateForDoctor,
  findNearestFreeSlots,
  getDoctorsMap,
  getFreeSlotsForDate,
  validateSlotRequest,
} from "@/lib/slots";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const doctorId = searchParams.get("doctor")?.trim() || "";
    const date = searchParams.get("date")?.trim() || "";
    const time = searchParams.get("time")?.trim() || "";

    const doctors = await getDoctorsMap();
    const doctor = doctors.get(doctorId);
    if (!doctor) {
      return NextResponse.json(
        { error: "Doctor not found." },
        { status: 400 }
      );
    }

    if (!date) {
      const nearestSlots = await findNearestFreeSlots(doctor, null, time || null);
      return NextResponse.json({ doctor, freeSlots: [], nearestSlots });
    }

    if (time) {
      const check = await validateSlotRequest(doctor, date, time);
      const freeSlots = await getFreeSlotsForDate(doctor, date);
      const nearestSlots = check.ok
        ? []
        : await findNearestFreeSlots(doctor, date, time);
      return NextResponse.json({
        doctor,
        date,
        time,
        available: check.ok,
        reason: check.ok ? null : check.message,
        freeSlots,
        nearestSlots,
      });
    }

    const dateCheck = checkDateForDoctor(doctor, date);
    const freeSlots = await getFreeSlotsForDate(doctor, date);
    const nearestSlots =
      dateCheck.ok && freeSlots.length > 0
        ? []
        : await findNearestFreeSlots(doctor, date, null);

    return NextResponse.json({
      doctor,
      date,
      available: dateCheck.ok && freeSlots.length > 0,
      reason: !dateCheck.ok
        ? dateCheck.message
        : freeSlots.length === 0
          ? `No free slots remaining for ${doctor.name} on ${date}.`
          : null,
      freeSlots,
      nearestSlots,
    });
  } catch (err) {
    console.error("Availability GET error:", err);
    return NextResponse.json(
      { error: "Failed to check availability." },
      { status: 500 }
    );
  }
}
