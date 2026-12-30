import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Vehicle } from "@/models/Vehicle";
import { generateRawQrToken, hashQrToken, encryptQrToken, decryptQrToken } from "@/lib/qr";
import { recordAudit } from "@/lib/audit";

const createVehicleSchema = z.object({
  vehicleNumber: z.string().min(2).max(30),
  vehicleType: z.string().min(2).max(50),
  brand: z.string().min(1).max(60),
  model: z.string().min(1).max(60),
  fuelType: z.enum(["Diesel", "Petrol", "Electric", "Hybrid", "CNG"]),
  tankCapacity: z.coerce.number().min(1).max(5000),
  vendor: z.string().max(120).optional().default(""),
  description: z.string().max(500).optional().default(""),
  notes: z.string().max(500).optional().default(""),
  status: z.enum(["AVAILABLE", "MAINTENANCE", "INACTIVE"]).optional().default("AVAILABLE"),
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
    if (status && status !== "ALL") {
      filter.status = status;
    }
    if (q) {
      filter.$or = [
        { vehicleNumber: { $regex: q, $options: "i" } },
        { brand: { $regex: q, $options: "i" } },
        { model: { $regex: q, $options: "i" } },
        { vehicleType: { $regex: q, $options: "i" } },
      ];
    }

    const vehicles = await Vehicle.find(filter).sort({ createdAt: -1 }).lean();

    const enriched = vehicles.map((v) => ({
      ...v,
      qrRawToken: v.qrTokenEncrypted ? decryptQrToken(v.qrTokenEncrypted) : null,
      qrTokenEncrypted: undefined,
      qrTokenHash: undefined,
    }));

    return NextResponse.json({ vehicles: enriched });
  } catch (err) {
    console.error("GET /api/admin/vehicles error:", err);
    return NextResponse.json({ error: "Failed to fetch vehicles" }, { status: 500 });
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
    const parsed = createVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedNumber = data.vehicleNumber.trim().toUpperCase();

    const existing = await Vehicle.findOne({ vehicleNumber: normalizedNumber }).lean();
    if (existing) {
      return NextResponse.json(
        { error: `Vehicle ${normalizedNumber} is already registered.` },
        { status: 409 }
      );
    }

    const rawToken = generateRawQrToken();
    const qrTokenHash = hashQrToken(rawToken);
    const qrTokenEncrypted = encryptQrToken(rawToken);

    const vehicle = await Vehicle.create({
      ...data,
      vehicleNumber: normalizedNumber,
      qrTokenHash,
      qrTokenEncrypted,
      qrTokenLastRotatedAt: new Date(),
    });

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: "VEHICLE_REGISTERED",
      recordType: "VEHICLE",
      recordId: vehicle.vehicleNumber,
      updatedValues: {
        vehicleNumber: vehicle.vehicleNumber,
        vehicleType: vehicle.vehicleType,
        brand: vehicle.brand,
        model: vehicle.model,
      },
    });

    return NextResponse.json(
      {
        vehicle: {
          ...vehicle.toObject(),
          qrRawToken: rawToken,
          qrTokenEncrypted: undefined,
          qrTokenHash: undefined,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/admin/vehicles error:", err);
    return NextResponse.json({ error: "Failed to register vehicle" }, { status: 500 });
  }
}

