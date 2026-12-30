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
    const fromDate = params.get("from");
    const toDate = params.get("to");
    const vehicleId = params.get("vehicleId");
    const driverId = params.get("driverId");

    const filter: Record<string, unknown> = {};
    if (fromDate || toDate) {
      filter.tripDate = {};
      if (fromDate) (filter.tripDate as Record<string, string>).$gte = fromDate;
      if (toDate) (filter.tripDate as Record<string, string>).$lte = toDate;
    }
    if (vehicleId && vehicleId !== "ALL") filter.vehicleId = vehicleId;
    if (driverId && driverId !== "ALL") filter.driverId = driverId;

    const trips = await Trip.find(filter)
      .sort({ tripStartTimestamp: -1 })
      .limit(1000)
      .populate("vehicleId", "vehicleNumber vehicleType brand model fuelType tankCapacity vendor")
      .populate("driverId", "fullName employeeId department")
      .populate("completedBy", "fullName employeeId email")
      .lean();

    // Daily usage summary for charts
    const dailyMap = new Map<string, { date: string; trips: number; distance: number; fuelAdded: number }>();
    for (const t of trips) {
      const key = t.tripDate;
      const cur = dailyMap.get(key) || { date: key, trips: 0, distance: 0, fuelAdded: 0 };
      cur.trips += 1;
      cur.distance += t.distanceTravelled || 0;
      cur.fuelAdded += t.fuelQuantity || 0;
      dailyMap.set(key, cur);
    }

    const dailyChart = Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const summary = {
      totalTrips: trips.length,
      completedTrips: trips.filter((t) => t.tripStatus === "COMPLETED").length,
      activeTrips: trips.filter((t) => t.tripStatus === "ACTIVE").length,
      crossDriverTrips: trips.filter((t) => t.closureMethod === "COMPLETED_BY_NEXT_DRIVER").length,
      totalDistance: trips.reduce((sum, t) => sum + (t.distanceTravelled || 0), 0),
      totalFuelAddedLitres: trips.reduce((sum, t) => sum + (t.fuelQuantity || 0), 0),
      needsWashCount: trips.filter(
        (t) => t.cleaningStatus === "Need to Wash" || t.cleaningStatus === "Not Cleaned"
      ).length,
      maintenanceIssuesCount: trips.filter(
        (t) =>
          t.vehicleCondition === "Damaged" ||
          t.vehicleCondition === "Requires Maintenance" ||
          t.vehicleCondition === "Minor Issue"
      ).length,
    };

    return NextResponse.json({ trips, dailyChart, summary });
  } catch (err) {
    console.error("GET /api/admin/reports error:", err);
    return NextResponse.json({ error: "Failed to generate report data" }, { status: 500 });
  }
}

