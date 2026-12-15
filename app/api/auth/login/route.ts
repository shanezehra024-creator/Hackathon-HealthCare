import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSql } from "@/lib/db";
import {
  createSessionToken,
  roleHomePath,
  SESSION_COOKIE_NAME,
  type SessionUser,
} from "@/lib/auth";
import type { UserRole } from "@/lib/seed-data";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const rows = await sql`
      SELECT id, email, password_hash, name, role, doctor_id
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const row = rows[0];
    const valid = await bcrypt.compare(password, row.password_hash as string);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const user: SessionUser = {
      userId: row.id as string,
      email: row.email as string,
      name: row.name as string,
      role: row.role as UserRole,
      doctorId: (row.doctor_id as string | null) ?? null,
    };

    const token = await createSessionToken(user);
    const response = NextResponse.json({
      user,
      redirectTo: roleHomePath(user.role),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in. Please check server configuration." },
      { status: 500 }
    );
  }
}
