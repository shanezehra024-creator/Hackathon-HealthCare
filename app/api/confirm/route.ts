import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { executePendingDecision } from "@/lib/confirm";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "patient") {
      return NextResponse.json(
        { error: "Only patients can confirm appointment requests." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const pendingId = Number(body?.pendingId);
    const decision =
      body?.decision === "cancel" || body?.decision === "dismiss"
        ? "dismiss"
        : "confirm";

    if (!Number.isInteger(pendingId) || pendingId <= 0) {
      return NextResponse.json(
        { error: "Invalid confirmation request ID." },
        { status: 400 }
      );
    }

    const result = await executePendingDecision(user, pendingId, decision);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, alternatives: result.alternatives },
        { status: result.status }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Confirm error:", err);
    return NextResponse.json(
      { error: "Could not complete confirmation." },
      { status: 500 }
    );
  }
}
