import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Vehicle } from "@/models/Vehicle";
import { Trip } from "@/models/Trip";
import { Setting } from "@/models/Setting";
import { Driver } from "@/models/Driver";
import { extractQrToken, hashQrToken } from "@/lib/qr";
import { checkRateLimit } from "@/lib/rate-limit";
import { formatColomboDate, formatColomboTime } from "@/lib/time";

// Ensure Driver schema is always registered for Mongoose populate in serverless cold starts
void Driver;

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`vehicle-lookup:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const tokenParam = req.nextUrl.searchParams.get("token");
    const vehicleNumberParam = req.nextUrl.searchParams.get("vehicleNumber");

    let vehicle = null;

    if (tokenParam) {
      const rawToken = extractQrToken(tokenParam);
      if (!rawToken) {
        return NextResponse.json({ error: "Invalid QR code token." }, { status: 400 });
      }
      const tokenHash = hashQrToken(rawToken);
      vehicle = await Vehicle.findOne({ qrTokenHash: tokenHash })
        .select("_id vehicleNumber vehicleType brand model fuelType tankCapacity status description")
        .lean();
    } else if (vehicleNumberParam) {
      const cleaned = vehicleNumberParam.trim().toUpperCase();
      vehicle = await Vehicle.findOne({ vehicleNumber: cleaned })
        .select("_id vehicleNumber vehicleType brand model fuelType tankCapacity status description")
        .lean();
    } else {
      return NextResponse.json(
        { error: "Provide a QR token or vehicle number." },
        { status: 400 }
      );
    }

    if (!vehicle) {
      return NextResponse.json(
        { error: "Vehicle not found or QR code is invalid / regenerated." },
        { status: 404 }
      );
    }

    if (vehicle.status === "INACTIVE") {
      return NextResponse.json(
        { error: "This vehicle is currently deactivated. Contact administrator." },
        { status: 403 }
      );
    }

    // Check for an active unfinished trip
    const activeTrip = await Trip.findOne({
      vehicleId: vehicle._id,
      tripStatus: "ACTIVE",
    })
      .populate({ path: "driverId", model: Driver, select: "fullName employeeId" })
      .populate({ path: "handovers.toDriverId", model: Driver, select: "fullName employeeId" })
      .lean();

    const setting = await Setting.findOne({ key: "GLOBAL" }).lean();

    const now = new Date();

    return NextResponse.json({
      vehicle,
      settings: {
        requireOdometerPhoto: setting?.requireOdometerPhoto ?? false,
        maxImageSizeMb: setting?.maxImageSizeMb ?? 10,
      },
      serverTime: {
        colomboDate: formatColomboDate(now),
        colomboTime: formatColomboTime(now),
        iso: now.toISOString(),
      },
      activeTrip: activeTrip
        ? {
            _id: activeTrip._id,
            tripId: activeTrip.tripId,
            tripDate: activeTrip.tripDate,
            tripStartTimestamp: activeTrip.tripStartTimestamp,
            tripStartColomboDate: formatColomboDate(activeTrip.tripStartTimestamp),
            tripStartColomboTime: formatColomboTime(activeTrip.tripStartTimestamp),
            startFuelLevel: activeTrip.startFuelLevel,
            startFuelPercentage: activeTrip.startFuelPercentage,
            startOdometer: activeTrip.startOdometer,
            tripStatus: activeTrip.tripStatus,
            driver: activeTrip.driverId
              ? {
                  _id: (activeTrip.driverId as unknown as { _id: string })._id,
                  fullName: (activeTrip.driverId as unknown as { fullName: string }).fullName,
                  employeeId: (activeTrip.driverId as unknown as { employeeId: string }).employeeId,
                }
              : null,
            activeHandover: (() => {
              const open = (activeTrip.handovers || []).find(
                (h) => h.status === "HANDED_OVER"
              );
              if (!open) return null;
              const toDrv = open.toDriverId as unknown as
                | { fullName?: string; employeeId?: string }
                | null
                | undefined;
              return {
                handoverId: open.handoverId,
                receiverName: toDrv?.fullName || open.toExternalName || "External Driver",
                isExternal: !toDrv?.fullName,
                specialNote: open.specialNote || "",
                handedOverAt: open.handedOverAt,
                handedOverColomboTime: formatColomboTime(open.handedOverAt),
                handoverOdometer: open.handoverOdometer ?? null,
              };
            })(),
            handoverCount: (activeTrip.handovers || []).length,
          }
        : null,
    });
  } catch (err) {
    console.error("GET /api/vehicles/lookup error:", err);
    const msg = err instanceof Error ? err.message : "Failed to identify vehicle";
    return NextResponse.json(
      {
        error: msg.includes("MONGODB_URI")
          ? "Database connection is not configured on the server."
          : msg.includes("ENOTFOUND") || msg.includes("timed out") || msg.includes("buffering")
          ? "Database connection timed out. Check MongoDB Atlas Network Access (0.0.0.0/0)."
          : `Failed to identify vehicle: ${msg}`,
      },
      { status: 500 }
    );
  }
}

