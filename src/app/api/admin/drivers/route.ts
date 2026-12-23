import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Driver } from "@/models/Driver";
import { recordAudit } from "@/lib/audit";

const createDriverSchema = z.object({
  fullName: z.string().min(2).max(100),
  employeeId: z.string().min(2).max(30),
  phone: z.string().min(6).max(30),
  department: z.string().min(2).max(60).default("Operations"),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const status = req.nextUrl.searchParams.get("status")?.trim();

    const filter: Record<string, unknown> = {};
    if (status && status !== "ALL") filter.status = status;
    if (q) {
      filter.$or = [
        { fullName: { $regex: q, $options: "i" } },
        { employeeId: { $regex: q, $options: "i" } },
        { phone: { $regex: q, $options: "i" } },
        { department: { $regex: q, $options: "i" } },
      ];
    }

    const drivers = await Driver.find(filter).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ drivers });
  } catch (err) {
    console.error("GET /api/admin/drivers error:", err);
    return NextResponse.json({ error: "Failed to fetch drivers" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const body = await req.json();
    const parsed = createDriverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const employeeId = parsed.data.employeeId.trim().toUpperCase();
    const existing = await Driver.findOne({ employeeId }).lean();
    if (existing) {
      return NextResponse.json(
        { error: `Driver with Employee ID ${employeeId} already exists.` },
        { status: 409 }
      );
    }

    const driver = await Driver.create({
      ...parsed.data,
      employeeId,
    });

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: "DRIVER_CREATED",
      recordType: "DRIVER",
      recordId: driver.employeeId,
      updatedValues: {
        fullName: driver.fullName,
        employeeId: driver.employeeId,
        department: driver.department,
      },
    });

    return NextResponse.json({ driver }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/drivers error:", err);
    return NextResponse.json({ error: "Failed to register driver" }, { status: 500 });
  }
}

