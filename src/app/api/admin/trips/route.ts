import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Trip } from "@/models/Trip";
import "@/models/Vehicle";
import "@/models/Driver";
import "@/models/AdminUser";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const params = req.nextUrl.searchParams;
    const status = params.get("status");
    const closureMethod = params.get("closureMethod");
    const vehicleId = params.get("vehicleId");
    const driverId = params.get("driverId");
    const date = params.get("date");
    const q = params.get("q")?.trim();
    const limit = Math.min(Number(params.get("limit") || 100), 500);

    const filter: Record<string, unknown> = {};
    if (status && status !== "ALL") filter.tripStatus = status;
    if (closureMethod && closureMethod !== "ALL") filter.closureMethod = closureMethod;
    if (vehicleId && vehicleId !== "ALL") filter.vehicleId = vehicleId;
    if (driverId && driverId !== "ALL") {
      filter.$or = [{ driverId }, { completedBy: driverId }];
    }
    if (date) filter.tripDate = date;
    if (q) {
      filter.tripId = { $regex: q, $options: "i" };
    }

    const trips = await Trip.find(filter)
      .sort({ tripStartTimestamp: -1 })
      .limit(limit)
      .populate("vehicleId", "vehicleNumber vehicleType brand model fuelType tankCapacity")
      .populate("driverId", "fullName employeeId phone")
      .populate("completedBy", "fullName employeeId email")
      .populate("odometerSuppliedBy", "fullName employeeId")
      .lean();

    return NextResponse.json({ trips });
  } catch (err) {
    console.error("GET /api/admin/trips error:", err);
    return NextResponse.json({ error: "Failed to load trips" }, { status: 500 });
  }
}

