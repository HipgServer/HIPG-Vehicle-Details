import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Driver } from "@/models/Driver";
import { Trip } from "@/models/Trip";
import { recordAudit } from "@/lib/audit";

const updateDriverSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().min(6).max(30).optional(),
  department: z.string().min(2).max(60).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { id } = await context.params;
    const driver = await Driver.findById(id).lean();
    if (!driver) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    const [startedTrips, completedByOtherTrips] = await Promise.all([
      Trip.find({ driverId: id })
        .sort({ tripStartTimestamp: -1 })
        .limit(50)
        .populate("vehicleId", "vehicleNumber vehicleType")
        .populate("completedBy", "fullName employeeId")
        .lean(),
      Trip.find({
        completedBy: id,
        closureMethod: "COMPLETED_BY_NEXT_DRIVER",
      })
        .sort({ closureTimestamp: -1 })
        .limit(50)
        .populate("vehicleId", "vehicleNumber vehicleType")
        .populate("driverId", "fullName employeeId")
        .lean(),
    ]);

    return NextResponse.json({ driver, startedTrips, completedByOtherTrips });
  } catch (err) {
    console.error("GET /api/admin/drivers/[id] error:", err);
    return NextResponse.json({ error: "Failed to load driver" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateDriverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const driver = await Driver.findById(id);
    if (!driver) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    const prev = {
      fullName: driver.fullName,
      phone: driver.phone,
      department: driver.department,
      status: driver.status,
    };

    Object.assign(driver, parsed.data);
    await driver.save();

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: "DRIVER_UPDATED",
      recordType: "DRIVER",
      recordId: driver.employeeId,
      previousValues: prev,
      updatedValues: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json({ driver });
  } catch (err) {
    console.error("PATCH /api/admin/drivers/[id] error:", err);
    return NextResponse.json({ error: "Failed to update driver" }, { status: 500 });
  }
}

