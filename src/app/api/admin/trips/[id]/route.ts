import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Trip } from "@/models/Trip";
import { Vehicle } from "@/models/Vehicle";
import { ImageRecord } from "@/models/ImageRecord";
import { AuditLog } from "@/models/AuditLog";
import { recordAudit } from "@/lib/audit";

const adminUpdateTripSchema = z.object({
  action: z.enum(["MANUAL_CLOSE", "CORRECT_DETAILS"]),
  reason: z.string().min(5, "A reason is required for all admin trip modifications."),
  endFuelLevel: z.enum(["Empty", "1/4", "1/2", "3/4", "Full"]).optional(),
  endFuelPercentage: z.coerce.number().min(0).max(100).optional(),
  endOdometer: z.coerce.number().min(0).optional(),
  fuelAdded: z.boolean().optional(),
  fuelQuantity: z.coerce.number().min(0).optional(),
  cleaningStatus: z
    .enum(["Cleaned", "Washed", "Need to Wash", "Not Cleaned"])
    .optional(),
  vehicleCondition: z
    .enum(["Good", "Minor Issue", "Damaged", "Requires Maintenance"])
    .optional(),
  specialNotes: z.string().max(1000).optional(),
  additionalRemarks: z.string().max(1000).optional(),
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
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { tripId: id };

    const trip = await Trip.findOne(query)
      .populate("vehicleId", "vehicleNumber vehicleType brand model fuelType tankCapacity status")
      .populate("driverId", "fullName employeeId phone department")
      .populate("completedBy", "fullName employeeId email")
      .populate("odometerSuppliedBy", "fullName employeeId")
      .populate("handovers.toDriverId", "fullName employeeId phone")
      .lean();

    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const [images, auditHistory] = await Promise.all([
      ImageRecord.find({ tripId: trip._id }).sort({ uploadedAt: 1 }).lean(),
      AuditLog.find({ recordType: "TRIP", recordId: trip.tripId })
        .sort({ timestamp: -1 })
        .lean(),
    ]);

    return NextResponse.json({ trip, images, auditHistory });
  } catch (err) {
    console.error("GET /api/admin/trips/[id] error:", err);
    return NextResponse.json({ error: "Failed to load trip details" }, { status: 500 });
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
    const parsed = adminUpdateTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { tripId: id };
    const trip = await Trip.findOne(query);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const previousValues = {
      tripStatus: trip.tripStatus,
      endFuelLevel: trip.endFuelLevel,
      endFuelPercentage: trip.endFuelPercentage,
      endOdometer: trip.endOdometer,
      distanceTravelled: trip.distanceTravelled,
      cleaningStatus: trip.cleaningStatus,
      vehicleCondition: trip.vehicleCondition,
      closureMethod: trip.closureMethod,
    };

    if (data.endOdometer !== undefined && data.endOdometer < trip.startOdometer) {
      return NextResponse.json(
        { error: `End odometer cannot be less than start odometer (${trip.startOdometer}).` },
        { status: 400 }
      );
    }

    const updatedValues: Record<string, unknown> = {};

    if (data.endFuelLevel !== undefined) {
      trip.endFuelLevel = data.endFuelLevel;
      updatedValues.endFuelLevel = data.endFuelLevel;
    }
    if (data.endFuelPercentage !== undefined) {
      trip.endFuelPercentage = data.endFuelPercentage;
      updatedValues.endFuelPercentage = data.endFuelPercentage;
    }
    if (data.endOdometer !== undefined) {
      trip.endOdometer = data.endOdometer;
      trip.distanceTravelled = data.endOdometer - trip.startOdometer;
      updatedValues.endOdometer = data.endOdometer;
      updatedValues.distanceTravelled = trip.distanceTravelled;
    }
    if (data.fuelAdded !== undefined) {
      trip.fuelAdded = data.fuelAdded;
      updatedValues.fuelAdded = data.fuelAdded;
    }
    if (data.fuelQuantity !== undefined) {
      trip.fuelQuantity = data.fuelQuantity;
      updatedValues.fuelQuantity = data.fuelQuantity;
    }
    if (data.cleaningStatus !== undefined) {
      trip.cleaningStatus = data.cleaningStatus;
      updatedValues.cleaningStatus = data.cleaningStatus;
    }
    if (data.vehicleCondition !== undefined) {
      trip.vehicleCondition = data.vehicleCondition;
      updatedValues.vehicleCondition = data.vehicleCondition;
    }
    if (data.specialNotes !== undefined) {
      trip.specialNotes = data.specialNotes;
      updatedValues.specialNotes = data.specialNotes;
    }
    if (data.additionalRemarks !== undefined) {
      trip.additionalRemarks = data.additionalRemarks;
      updatedValues.additionalRemarks = data.additionalRemarks;
    }

    if (data.action === "MANUAL_CLOSE" && trip.tripStatus === "ACTIVE") {
      trip.tripStatus = "COMPLETED";
      trip.closureTimestamp = new Date();
      trip.completedBy = new mongoose.Types.ObjectId(session.userId);
      trip.completedByModel = "AdminUser";
      trip.closureMethod = "ADMIN_MANUAL";
      trip.closureReason = data.reason;

      updatedValues.tripStatus = "COMPLETED";
      updatedValues.closureMethod = "ADMIN_MANUAL";

      const needsMaint =
        trip.vehicleCondition === "Damaged" ||
        trip.vehicleCondition === "Requires Maintenance";

      await Vehicle.findByIdAndUpdate(trip.vehicleId, {
        $set: {
          status: needsMaint ? "MAINTENANCE" : "AVAILABLE",
          activeTripId: null,
        },
      });
    }

    await trip.save();

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: data.action === "MANUAL_CLOSE" ? "ADMIN_MANUAL_TRIP_CLOSE" : "ADMIN_TRIP_CORRECTION",
      recordType: "TRIP",
      recordId: trip.tripId,
      previousValues,
      updatedValues,
      reason: data.reason,
    });

    return NextResponse.json({ trip, message: "Trip updated and audit logged." });
  } catch (err) {
    console.error("PATCH /api/admin/trips/[id] error:", err);
    return NextResponse.json({ error: "Failed to update trip" }, { status: 500 });
  }
}

