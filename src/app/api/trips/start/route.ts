import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Vehicle } from "@/models/Vehicle";
import { Driver } from "@/models/Driver";
import { Trip } from "@/models/Trip";
import { ImageRecord, type ImageType } from "@/models/ImageRecord";
import { Setting } from "@/models/Setting";
import { generateTripId } from "@/lib/qr";
import { formatColomboDate } from "@/lib/time";
import { uploadImageToStorage, type UploadImageResult } from "@/lib/google-drive";
import { recordAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

const startTripSchema = z.object({
  vehicleId: z.string().min(1),
  driverId: z.string().min(1),
  startFuelLevel: z.enum(["Empty", "1/4", "1/2", "3/4", "Full"]),
  startFuelPercentage: z.coerce.number().min(0).max(100),
  startOdometer: z.coerce.number().min(0),
  startFuelNotes: z.string().max(1000).optional().default(""),
  startVehicleCondition: z
    .enum(["Good", "Minor Issue", "Damaged", "Requires Maintenance"])
    .optional()
    .default("Good"),
  startConditionNotes: z.string().max(1000).optional().default(""),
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
    // Standalone MongoDB without replica set throws code 20 / IllegalOperation on transactions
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
  const rl = checkRateLimit(`trip-start:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const formData = await req.formData();

    const parsed = startTripSchema.safeParse({
      vehicleId: formData.get("vehicleId"),
      driverId: formData.get("driverId"),
      startFuelLevel: formData.get("startFuelLevel"),
      startFuelPercentage: formData.get("startFuelPercentage"),
      startOdometer: formData.get("startOdometer"),
      startFuelNotes: formData.get("startFuelNotes") || "",
      startVehicleCondition: formData.get("startVehicleCondition") || "Good",
      startConditionNotes: formData.get("startConditionNotes") || "",
      idempotencyKey: formData.get("idempotencyKey") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Idempotency check
    if (data.idempotencyKey) {
      const existingByKey = await Trip.findOne({ idempotencyKey: data.idempotencyKey }).lean();
      if (existingByKey) {
        return NextResponse.json({
          trip: existingByKey,
          message: "Vehicle trip started successfully.",
          idempotent: true,
        });
      }
    }

    const [vehicle, driver, setting, existingActive] = await Promise.all([
      Vehicle.findById(data.vehicleId),
      Driver.findById(data.driverId),
      Setting.findOne({ key: "GLOBAL" }).lean(),
      Trip.findOne({ vehicleId: data.vehicleId, tripStatus: "ACTIVE" }).lean(),
    ]);

    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    }
    if (vehicle.status === "INACTIVE") {
      return NextResponse.json({ error: "Vehicle is deactivated." }, { status: 403 });
    }
    if (vehicle.status === "MAINTENANCE") {
      return NextResponse.json(
        { error: "Vehicle is currently under maintenance and cannot start a trip." },
        { status: 409 }
      );
    }
    if (!driver || driver.status !== "ACTIVE") {
      return NextResponse.json({ error: "Selected driver is not active." }, { status: 400 });
    }

    if (existingActive) {
      return NextResponse.json(
        {
          error:
            "This vehicle has an unfinished trip. Please complete the previous trip before starting a new one.",
          code: "ACTIVE_TRIP_EXISTS",
        },
        { status: 409 }
      );
    }

    const startFuelFile = formData.get("startFuelImage") as File | null;
    if (!startFuelFile || startFuelFile.size === 0) {
      return NextResponse.json(
        { error: "Starting fuel meter image is required." },
        { status: 400 }
      );
    }

    const startOdometerFile = formData.get("startOdometerImage") as File | null;
    if (
      setting?.requireOdometerPhoto &&
      (!startOdometerFile || startOdometerFile.size === 0) &&
      (!startFuelFile || startFuelFile.size === 0)
    ) {
      return NextResponse.json(
        { error: "Starting odometer photo is required by administrator settings." },
        { status: 400 }
      );
    }

    const tripId = generateTripId();
    const now = new Date();
    const tripDate = formatColomboDate(now);

    // Upload required images to Google Drive BEFORE creating active trip
    const fuelBuffer = Buffer.from(await startFuelFile.arrayBuffer());
    const uploadedFuel = await uploadImageToStorage({
      buffer: fuelBuffer,
      fileName: startFuelFile.name || "start-fuel.jpg",
      mimeType: startFuelFile.type || "image/jpeg",
      imageType: "START_FUEL",
      vehicleCode: vehicle.vehicleNumber,
      tripId,
    });

    let uploadedOdo = null;
    if (startOdometerFile && startOdometerFile.size > 0) {
      const odoBuffer = Buffer.from(await startOdometerFile.arrayBuffer());
      uploadedOdo = await uploadImageToStorage({
        buffer: odoBuffer,
        fileName: startOdometerFile.name || "start-odometer.jpg",
        mimeType: startOdometerFile.type || "image/jpeg",
        imageType: "ODOMETER_START",
        vehicleCode: vehicle.vehicleNumber,
        tripId,
      });
    }

    // Optional pre-trip condition / existing damage photos (max 3)
    const startConditionFiles = formData
      .getAll("startConditionImages")
      .filter((f): f is File => f instanceof File && f.size > 0)
      .slice(0, 3);

    const uploadedPreTripImages: UploadImageResult[] = [];
    for (let i = 0; i < startConditionFiles.length; i++) {
      const file = startConditionFiles[i];
      const buf = Buffer.from(await file.arrayBuffer());
      const res = await uploadImageToStorage({
        buffer: buf,
        fileName: file.name || `pre-trip-condition-${i + 1}.jpg`,
        mimeType: file.type || "image/jpeg",
        imageType: "PRE_TRIP_CONDITION",
        vehicleCode: vehicle.vehicleNumber,
        tripId,
      });
      uploadedPreTripImages.push(res);
    }

    const createdTrip = await runWithOptionalTransaction(async (session) => {
      const opts = session ? { session } : undefined;

      const [trip] = await Trip.create(
        [
          {
            tripId,
            vehicleId: vehicle._id,
            driverId: driver._id,
            tripDate,
            tripStatus: "ACTIVE",
            tripStartTimestamp: now,
            startFuelLevel: data.startFuelLevel,
            startFuelPercentage: data.startFuelPercentage,
            startOdometer: data.startOdometer,
            startFuelNotes: data.startFuelNotes,
            startVehicleCondition: data.startVehicleCondition,
            startConditionNotes: data.startConditionNotes,
            idempotencyKey: data.idempotencyKey,
          },
        ],
        opts
      );

      const updatedVehicle = await Vehicle.findOneAndUpdate(
        { _id: vehicle._id, status: { $ne: "IN_USE" } },
        { $set: { status: "IN_USE", activeTripId: trip._id } },
        { new: true, ...(opts || {}) }
      );

      if (!updatedVehicle) {
        throw new Error("CONCURRENT_VEHICLE_RESERVATION");
      }

      const imageDocs: Array<{
        tripId: mongoose.Types.ObjectId;
        vehicleId: mongoose.Types.ObjectId;
        driverId: mongoose.Types.ObjectId;
        imageType: ImageType;
        googleDriveFileId: string;
        storageProvider: "GOOGLE_DRIVE" | "LOCAL_FALLBACK";
        fileName: string;
        mimeType: string;
        fileSize: number;
        uploadedAt: Date;
      }> = [
        {
          tripId: trip._id,
          vehicleId: vehicle._id,
          driverId: driver._id,
          imageType: "START_FUEL",
          googleDriveFileId: uploadedFuel.fileId,
          storageProvider: uploadedFuel.storageProvider,
          fileName: uploadedFuel.fileName,
          mimeType: uploadedFuel.mimeType,
          fileSize: uploadedFuel.fileSize,
          uploadedAt: now,
        },
      ];

      if (uploadedOdo) {
        imageDocs.push({
          tripId: trip._id,
          vehicleId: vehicle._id,
          driverId: driver._id,
          imageType: "ODOMETER_START" as const,
          googleDriveFileId: uploadedOdo.fileId,
          storageProvider: uploadedOdo.storageProvider,
          fileName: uploadedOdo.fileName,
          mimeType: uploadedOdo.mimeType,
          fileSize: uploadedOdo.fileSize,
          uploadedAt: now,
        });
      }

      for (const preImg of uploadedPreTripImages) {
        imageDocs.push({
          tripId: trip._id,
          vehicleId: vehicle._id,
          driverId: driver._id,
          imageType: "PRE_TRIP_CONDITION",
          googleDriveFileId: preImg.fileId,
          storageProvider: preImg.storageProvider,
          fileName: preImg.fileName,
          mimeType: preImg.mimeType,
          fileSize: preImg.fileSize,
          uploadedAt: now,
        });
      }

      await ImageRecord.create(
        imageDocs,
        session ? { session, ordered: true } : undefined
      );
      return trip;
    });

    await recordAudit({
      actorType: "DRIVER",
      actorId: driver._id,
      actorName: `${driver.fullName} (${driver.employeeId})`,
      action: "TRIP_STARTED",
      recordType: "TRIP",
      recordId: createdTrip.tripId,
      updatedValues: {
        vehicleNumber: vehicle.vehicleNumber,
        startFuelLevel: data.startFuelLevel,
        startFuelPercentage: data.startFuelPercentage,
        startOdometer: data.startOdometer,
      },
    });

    return NextResponse.json(
      {
        trip: createdTrip,
        message: "Vehicle trip started successfully.",
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number; message?: string };
    if (
      mongoErr?.code === 11000 ||
      mongoErr?.message === "CONCURRENT_VEHICLE_RESERVATION"
    ) {
      return NextResponse.json(
        {
          error:
            "This vehicle already has an active trip (concurrent scan detected). Please refresh.",
          code: "ACTIVE_TRIP_EXISTS",
        },
        { status: 409 }
      );
    }
    console.error("POST /api/trips/start error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start trip" },
      { status: 500 }
    );
  }
}

