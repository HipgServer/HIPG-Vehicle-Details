import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { AdminUser } from "@/models/AdminUser";
import { verifyPassword, signAdminToken, ADMIN_SESSION_COOKIE } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`admin-login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    await connectDB();
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email or password format." }, { status: 400 });
    }

    const user = await AdminUser.findOne({ email: parsed.data.email.toLowerCase() });
    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = await signAdminToken({
      userId: String(user._id),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    await recordAudit({
      actorType: "ADMIN",
      actorId: user._id,
      actorName: user.fullName,
      action: "ADMIN_LOGIN",
      recordType: "AUTH",
      recordId: String(user._id),
    });

    const response = NextResponse.json({
      user: {
        userId: String(user._id),
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    });

    response.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (err) {
    console.error("POST /api/admin/auth/login error:", err);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}

