import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Vehicle } from "@/models/Vehicle";
import { Trip } from "@/models/Trip";
import { recordAudit } from "@/lib/audit";

const updateVehicleSchema = z.object({
  vehicleType: z.string().min(2).max(50).optional(),
  brand: z.string().min(1).max(60).optional(),
  model: z.string().min(1).max(60).optional(),
  fuelType: z.enum(["Diesel", "Petrol", "Electric", "Hybrid", "CNG"]).optional(),
  tankCapacity: z.coerce.number().min(1).max(5000).optional(),
  vendor: z.string().max(120).optional(),
  description: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
  status: z.enum(["AVAILABLE", "IN_USE", "MAINTENANCE", "INACTIVE"]).optional(),
  maintenanceNote: z.string().max(500).optional(),
  sentForMaintenanceAt: z.string().optional().nullable(),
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
    const vehicle = await Vehicle.findById(id)
      .select("-qrTokenHash -qrTokenEncrypted")
      .lean();
    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    const trips = await Trip.find({ vehicleId: id })
      .sort({ tripStartTimestamp: -1 })
      .limit(50)
      .populate("driverId", "fullName employeeId")
      .populate("completedBy", "fullName employeeId")
      .lean();

    return NextResponse.json({ vehicle, trips });
  } catch (err) {
    console.error("GET /api/admin/vehicles/[id] error:", err);
    return NextResponse.json({ error: "Failed to load vehicle" }, { status: 500 });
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
    const parsed = updateVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await Vehicle.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    const prev = {
      vehicleType: existing.vehicleType,
      brand: existing.brand,
      model: existing.model,
      fuelType: existing.fuelType,
      tankCapacity: existing.tankCapacity,
      vendor: existing.vendor,
      status: existing.status,
    };

    const wasStatus = existing.status;
    Object.assign(existing, parsed.data);

    // Automatically track when a vehicle is sent for maintenance/breakdown
    if (parsed.data.status === "MAINTENANCE") {
      if (parsed.data.sentForMaintenanceAt) {
        existing.sentForMaintenanceAt = new Date(parsed.data.sentForMaintenanceAt);
      } else if (wasStatus !== "MAINTENANCE" || !existing.sentForMaintenanceAt) {
        existing.sentForMaintenanceAt = new Date();
      }
    } else if (parsed.data.status === "AVAILABLE") {
      existing.sentForMaintenanceAt = null;
      existing.maintenanceNote = "";
    }
    await existing.save();

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: "VEHICLE_UPDATED",
      recordType: "VEHICLE",
      recordId: existing.vehicleNumber,
      previousValues: prev,
      updatedValues: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json({ vehicle: existing });
  } catch (err) {
    console.error("PATCH /api/admin/vehicles/[id] error:", err);
    return NextResponse.json({ error: "Failed to update vehicle" }, { status: 500 });
  }
}

export async function DELETE(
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
    const vehicle = await Vehicle.findById(id);
    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    if (vehicle.status === "IN_USE") {
      return NextResponse.json(
        { error: "Cannot deactivate a vehicle while it has an active trip." },
        { status: 409 }
      );
    }

    // Never hard-delete if historical records exist; deactivate instead
    const tripCount = await Trip.countDocuments({ vehicleId: id });
    vehicle.status = "INACTIVE";
    await vehicle.save();

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: "VEHICLE_DEACTIVATED",
      recordType: "VEHICLE",
      recordId: vehicle.vehicleNumber,
      reason: tripCount > 0 ? `Deactivated (${tripCount} historical trips preserved)` : "Deactivated by admin",
    });

    return NextResponse.json({
      ok: true,
      message: `Vehicle ${vehicle.vehicleNumber} deactivated.`,
    });
  } catch (err) {
    console.error("DELETE /api/admin/vehicles/[id] error:", err);
    return NextResponse.json({ error: "Failed to deactivate vehicle" }, { status: 500 });
  }
}

