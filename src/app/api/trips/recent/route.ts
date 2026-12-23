import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Trip } from "@/models/Trip";
import "@/models/Vehicle";
import "@/models/Driver";
import { formatColomboDate, formatColomboTime } from "@/lib/time";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`trips-recent:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const range = req.nextUrl.searchParams.get("range") || "today";
    const now = new Date();
    const start = new Date(now);

    if (range === "today") {
      start.setUTCHours(0, 0, 0, 0);
      // Adjust roughly for UTC+5:30 start of day
      start.setTime(start.getTime() - 6 * 60 * 60 * 1000);
    } else if (range === "week") {
      start.setDate(now.getDate() - 7);
    } else {
      start.setDate(now.getDate() - 30);
    }

    const trips = await Trip.find({
      tripStartTimestamp: { $gte: start },
    })
      .sort({ tripStartTimestamp: -1 })
      .limit(50)
      .populate("vehicleId", "vehicleNumber vehicleType")
      .populate("driverId", "fullName employeeId")
      .select(
        "tripId tripDate tripStatus tripStartTimestamp closureTimestamp distanceTravelled closureMethod vehicleId driverId"
      )
      .lean();

    const formatted = trips.map((t) => ({
      _id: t._id,
      tripId: t.tripId,
      tripStatus: t.tripStatus,
      distanceTravelled: t.distanceTravelled ?? null,
      closureMethod: t.closureMethod || null,
      vehicleNumber: (t.vehicleId as unknown as { vehicleNumber?: string })?.vehicleNumber || "—",
      vehicleType: (t.vehicleId as unknown as { vehicleType?: string })?.vehicleType || "",
      driverName: (t.driverId as unknown as { fullName?: string })?.fullName || "—",
      date: formatColomboDate(t.tripStartTimestamp),
      startTime: formatColomboTime(t.tripStartTimestamp).replace(/:\d{2}\s/, " "),
      endTime: t.closureTimestamp
        ? formatColomboTime(t.closureTimestamp).replace(/:\d{2}\s/, " ")
        : null,
    }));

    return NextResponse.json({ trips: formatted });
  } catch (err) {
    console.error("GET /api/trips/recent error:", err);
    return NextResponse.json({ error: "Failed to load trip history" }, { status: 500 });
  }
}

