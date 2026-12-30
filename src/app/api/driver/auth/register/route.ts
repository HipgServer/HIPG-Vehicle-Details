import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Driver } from "@/models/Driver";
import { hashPassword, signDriverToken, DRIVER_SESSION_COOKIE } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required (min 2 characters).").max(80),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Username must be at least 3 characters.")
      .max(30, "Username is too long.")
      .regex(/^[a-z0-9._-]+$/, "Username can only use letters, numbers, dot, _ or -"),
    phone: z
      .string()
      .trim()
      .min(9, "Enter a valid mobile number.")
      .max(15, "Mobile number is too long."),
    pin: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits."),
    confirmPin: z.string().regex(/^\d{4}$/, "Confirm PIN must be exactly 4 digits."),
  })
  .refine((data) => data.pin === data.confirmPin, {
    message: "PIN numbers do not match. Please enter the same 4-digit PIN twice.",
    path: ["confirmPin"],
  });

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`driver-register:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    await connectDB();
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid registration details.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const { fullName, username, phone, pin } = parsed.data;

    const existingUsername = await Driver.findOne({ username }).lean();
    if (existingUsername) {
      return NextResponse.json(
        { error: "This username is already taken. Please choose another username or Login." },
        { status: 409 }
      );
    }

    const pinHash = await hashPassword(pin);
    const employeeId = `DRV-${crypto.randomBytes(2).toString("hex").toUpperCase()}${Math.floor(
      10 + Math.random() * 89
    )}`;

    const driver = await Driver.create({
      fullName,
      employeeId,
      username,
      pinHash,
      phone,
      department: "Operations",
      status: "ACTIVE",
      lastLoginAt: new Date(),
    });

    const token = await signDriverToken({
      driverId: String(driver._id),
      username: driver.username || username,
      fullName: driver.fullName,
      employeeId: driver.employeeId,
      phone: driver.phone,
      department: driver.department,
    });

    await recordAudit({
      actorType: "DRIVER",
      actorId: driver._id,
      actorName: `${driver.fullName} (@${driver.username})`,
      action: "DRIVER_SELF_REGISTERED",
      recordType: "DRIVER",
      recordId: driver.employeeId,
      updatedValues: {
        username: driver.username,
        phone: driver.phone,
        fullName: driver.fullName,
      },
    });

    const driverPayload = {
      _id: String(driver._id),
      fullName: driver.fullName,
      employeeId: driver.employeeId,
      username: driver.username,
      phone: driver.phone,
      department: driver.department,
    };

    const response = NextResponse.json({ driver: driverPayload }, { status: 201 });
    response.cookies.set(DRIVER_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 90, // 90 days persistent mobile login
    });

    return response;
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "Username or Employee ID already exists." },
        { status: 409 }
      );
    }
    console.error("POST /api/driver/auth/register error:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}

