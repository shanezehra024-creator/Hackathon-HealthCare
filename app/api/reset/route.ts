import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resetDemoData } from "@/lib/seed-data";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "reception") {
      return NextResponse.json(
        { error: "Only reception can reset demo data." },
        { status: 403 }
      );
    }

    await resetDemoData();
    return NextResponse.json({
      ok: true,
      message: "Demo data reset to initial state.",
    });
  } catch (err) {
    console.error("Reset error:", err);
    return NextResponse.json(
      { error: "Failed to reset demo data." },
      { status: 500 }
    );
  }
}
