import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Vehicle } from "@/models/Vehicle";
import { Driver } from "@/models/Driver";
import { Trip } from "@/models/Trip";
import { ImageRecord, type ImageType } from "@/models/ImageRecord";
import { uploadImageToStorage } from "@/lib/google-drive";
import { recordAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

const completeTripSchema = z.object({
  tripId: z.string().min(1),
  completingDriverId: z.string().min(1),
  endFuelLevel: z.enum(["Empty", "1/4", "1/2", "3/4", "Full"]),
  endFuelPercentage: z.coerce.number().min(0).max(100),
  endOdometer: z.coerce.number().min(0),
  fuelAdded: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === "true"),
  fuelQuantity: z.coerce.number().min(0).optional().default(0),
  fuelType: z.string().max(50).optional().default(""),
  cleaningStatus: z
    .enum(["Cleaned", "Washed", "Need to Wash", "Not Cleaned"])
    .optional(),
  cleaningNotes: z.string().max(1000).optional().default(""),
  vehicleCondition: z
    .enum(["Good", "Minor Issue", "Damaged", "Requires Maintenance"])
    .optional()
    .default("Good"),
  problemDescription: z.string().max(1000).optional().default(""),
  specialNotes: z.string().max(1000).optional().default(""),
  additionalRemarks: z.string().max(1000).optional().default(""),
  idempotencyKey: z.string().max(128).optional(),
});

async function runWithOptionalTransaction<T>(
  fn: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (
      msg.includes("Transaction numbers are only allowed on a replica set") ||
      msg.includes("replica set")
    ) {
      return await fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`trip-complete:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const formData = await req.formData();

    const parsed = completeTripSchema.safeParse({
      tripId: formData.get("tripId"),
      completingDriverId: formData.get("completingDriverId"),
      endFuelLevel: formData.get("endFuelLevel"),
      endFuelPercentage: formData.get("endFuelPercentage"),
      endOdometer: formData.get("endOdometer"),
      fuelAdded: formData.get("fuelAdded") || "false",
      fuelQuantity: formData.get("fuelQuantity") || 0,
      fuelType: formData.get("fuelType") || "",
      cleaningStatus: formData.get("cleaningStatus") || undefined,
      cleaningNotes: formData.get("cleaningNotes") || "",
      vehicleCondition: formData.get("vehicleCondition") || "Good",
      problemDescription: formData.get("problemDescription") || "",
      specialNotes: formData.get("specialNotes") || "",
      additionalRemarks: formData.get("additionalRemarks") || "",
      idempotencyKey: formData.get("idempotencyKey") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Look up trip by _id or human tripId
    const tripQuery = mongoose.Types.ObjectId.isValid(data.tripId)
      ? { _id: data.tripId }
      : { tripId: data.tripId };

    const trip = await Trip.findOne(tripQuery);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }

    if (trip.tripStatus !== "ACTIVE") {
      return NextResponse.json(
        { error: "This trip has already been completed or closed." },
        { status: 409 }
      );
    }

    if (data.endOdometer < trip.startOdometer) {
      return NextResponse.json(
        {
          error: `Ending odometer (${data.endOdometer}) cannot be less than starting odometer (${trip.startOdometer}).`,
        },
        { status: 400 }
      );
    }

    const [completingDriver, vehicle] = await Promise.all([
      Driver.findById(data.completingDriverId),
      Vehicle.findById(trip.vehicleId),
    ]);

    if (!completingDriver || completingDriver.status !== "ACTIVE") {
      return NextResponse.json({ error: "Selected driver is not active." }, { status: 400 });
    }
    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    }

    // End fuel image is MANDATORY
    const endFuelFile = formData.get("endFuelImage") as File | null;
    if (!endFuelFile || endFuelFile.size === 0) {
      return NextResponse.json(
        { error: "Ending fuel meter / dashboard image is required." },
        { status: 400 }
      );
    }

    // Upload all provided images BEFORE marking trip completed
    const fileMappings: Array<{ field: string; imageType: ImageType; required?: boolean }> = [
      { field: "endFuelImage", imageType: "END_FUEL", required: true },
      { field: "fuelReceiptImage", imageType: "FUEL_RECEIPT" },
      { field: "endOdometerImage", imageType: "ODOMETER_END" },
      { field: "conditionImage", imageType: "VEHICLE_CONDITION" },
      { field: "cleaningImage", imageType: "CLEANING" },
    ];

    const uploadedImages: Array<{
      imageType: ImageType;
      fileId: string;
      storageProvider: "GOOGLE_DRIVE" | "LOCAL_FALLBACK";
      fileName: string;
      mimeType: string;
      fileSize: number;
    }> = [];

    for (const item of fileMappings) {
      const file = formData.get(item.field) as File | null;
      if (file && file.size > 0) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const res = await uploadImageToStorage({
          buffer,
          fileName: file.name || `${item.imageType.toLowerCase()}.jpg`,
          mimeType: file.type || "image/jpeg",
          imageType: item.imageType,
          vehicleCode: vehicle.vehicleNumber,
          tripId: trip.tripId,
        });
        uploadedImages.push({ imageType: item.imageType, ...res });
      }
    }

    // Support multiple end-of-trip damage / condition images (up to 3) via conditionImages
    const extraConditionFiles = formData
      .getAll("conditionImages")
      .filter((f): f is File => f instanceof File && f.size > 0)
      .slice(0, 3);
    for (let i = 0; i < extraConditionFiles.length; i++) {
      const file = extraConditionFiles[i];
      const buffer = Buffer.from(await file.arrayBuffer());
      const res = await uploadImageToStorage({
        buffer,
        fileName: file.name || `damage-${i + 1}.jpg`,
        mimeType: file.type || "image/jpeg",
        imageType: "VEHICLE_CONDITION",
        vehicleCode: vehicle.vehicleNumber,
        tripId: trip.tripId,
      });
      uploadedImages.push({ imageType: "VEHICLE_CONDITION", ...res });
    }

    const isSameDriver = String(trip.driverId) === String(completingDriver._id);
    const closureMethod = isSameDriver ? "NORMAL" : "COMPLETED_BY_NEXT_DRIVER";
    const now = new Date();
    const distanceTravelled = data.endOdometer - trip.startOdometer;

    const needsMaintenance =
      data.vehicleCondition === "Damaged" ||
      data.vehicleCondition === "Requires Maintenance";

    const updatedTrip = await runWithOptionalTransaction(async (session) => {
      const opts = session ? { session } : undefined;

      // Atomically close ONLY if still ACTIVE; NEVER overwrite trip.driverId or tripStartTimestamp
      const closed = await Trip.findOneAndUpdate(
        { _id: trip._id, tripStatus: "ACTIVE" },
        {
          $set: {
            tripStatus: "COMPLETED",
            closureTimestamp: now,
            ...(isSameDriver ? { actualEndTime: now } : {}),
            endFuelLevel: data.endFuelLevel,
            endFuelPercentage: data.endFuelPercentage,
            endOdometer: data.endOdometer,
            distanceTravelled,
            odometerSuppliedBy: completingDriver._id,
            fuelAdded: data.fuelAdded,
            fuelQuantity: data.fuelAdded ? data.fuelQuantity : 0,
            fuelType: data.fuelAdded ? data.fuelType || vehicle.fuelType : undefined,
            cleaningStatus: data.cleaningStatus,
            cleaningNotes: data.cleaningNotes,
            vehicleCondition: data.vehicleCondition,
            problemDescription: data.problemDescription,
            specialNotes: data.specialNotes,
            additionalRemarks: data.additionalRemarks,
            completedBy: completingDriver._id,
            completedByModel: "Driver",
            closureMethod,
            closureReason: isSameDriver
              ? "Normal driver completion"
              : "Completed by next scanning driver because previous trip was left open",
          },
        },
        { new: true, ...(opts || {}) }
      );

      if (!closed) {
        throw new Error("TRIP_ALREADY_CLOSED");
      }

      await Vehicle.findByIdAndUpdate(
        vehicle._id,
        {
          $set: {
            status: needsMaintenance ? "MAINTENANCE" : "AVAILABLE",
            activeTripId: null,
            ...(needsMaintenance
              ? {
                  sentForMaintenanceAt: now,
                  maintenanceNote:
                    data.problemDescription ||
                    `Reported as "${data.vehicleCondition}" when completing trip ${trip.tripId}`,
                }
              : {}),
          },
        },
        opts
      );

      await ImageRecord.create(
        uploadedImages.map((img) => ({
          tripId: trip._id,
          vehicleId: vehicle._id,
          driverId: completingDriver._id,
          imageType: img.imageType,
          googleDriveFileId: img.fileId,
          storageProvider: img.storageProvider,
          fileName: img.fileName,
          mimeType: img.mimeType,
          fileSize: img.fileSize,
          uploadedAt: now,
        })),
        session ? { session, ordered: true } : undefined
      );

      return closed;
    });

    await recordAudit({
      actorType: "DRIVER",
      actorId: completingDriver._id,
      actorName: `${completingDriver.fullName} (${completingDriver.employeeId})`,
      action: isSameDriver ? "TRIP_COMPLETED" : "TRIP_COMPLETED_BY_NEXT_DRIVER",
      recordType: "TRIP",
      recordId: updatedTrip.tripId,
      previousValues: { tripStatus: "ACTIVE", originalDriverId: String(trip.driverId) },
      updatedValues: {
        tripStatus: "COMPLETED",
        closureMethod,
        completedBy: String(completingDriver._id),
        endFuelLevel: data.endFuelLevel,
        endFuelPercentage: data.endFuelPercentage,
        endOdometer: data.endOdometer,
        distanceTravelled,
      },
    });

    return NextResponse.json({
      trip: updatedTrip,
      closureMethod,
      message: isSameDriver
        ? "Trip completed successfully."
        : "Previous trip completed successfully. You can now start a new vehicle trip.",
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "TRIP_ALREADY_CLOSED") {
      return NextResponse.json(
        { error: "This trip was already completed by another request." },
        { status: 409 }
      );
    }
    console.error("POST /api/trips/complete error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to complete trip" },
      { status: 500 }
    );
  }
}

