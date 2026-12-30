import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Driver } from "@/models/Driver";
import { verifyPassword, signDriverToken, DRIVER_SESSION_COOKIE } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const loginSchema = z.object({
  username: z.string().trim().min(2, "Enter your username or mobile number."),
  pin: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits."),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`driver-login:${ip}`, 30, 60_000);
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
      const firstIssue = parsed.error.issues[0]?.message || "Invalid username or PIN.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const identifier = parsed.data.username.trim();
    const driver = await Driver.findOne({
      $or: [
        { username: identifier.toLowerCase() },
        { phone: identifier },
        { employeeId: identifier.toUpperCase() },
      ],
    });

    if (!driver || driver.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Driver account not found. Please register first." },
        { status: 401 }
      );
    }

    if (!driver.pinHash) {
      return NextResponse.json(
        { error: "No PIN set for this driver yet. Please register a new account or contact Admin." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.pin, driver.pinHash);
    if (!valid) {
      return NextResponse.json({ error: "Incorrect 4-digit PIN." }, { status: 401 });
    }

    driver.lastLoginAt = new Date();
    await driver.save();

    const token = await signDriverToken({
      driverId: String(driver._id),
      username: driver.username || driver.phone,
      fullName: driver.fullName,
      employeeId: driver.employeeId,
      phone: driver.phone,
      department: driver.department,
    });

    const driverPayload = {
      _id: String(driver._id),
      fullName: driver.fullName,
      employeeId: driver.employeeId,
      username: driver.username || driver.phone,
      phone: driver.phone,
      department: driver.department,
    };

    const response = NextResponse.json({ driver: driverPayload });
    response.cookies.set(DRIVER_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 90, // 90 days persistent mobile login
    });

    return response;
  } catch (err) {
    console.error("POST /api/driver/auth/login error:", err);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}

