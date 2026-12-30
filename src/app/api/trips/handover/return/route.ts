import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Trip } from "@/models/Trip";
import { Vehicle } from "@/models/Vehicle";
import { ImageRecord } from "@/models/ImageRecord";
import { uploadImageToStorage } from "@/lib/google-drive";
import { recordAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`trip-handover-return:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const formData = await req.formData();

    const tripIdParam = String(formData.get("tripId") || "").trim();
    const handoverId = String(formData.get("handoverId") || "").trim();
    const returnOdometerRaw = formData.get("returnOdometer");
    const returnOdometer =
      returnOdometerRaw !== null && String(returnOdometerRaw).trim() !== ""
        ? Number(returnOdometerRaw)
        : undefined;
    const returnDamageNote = String(formData.get("returnDamageNote") || "").trim();
    const meterFile = formData.get("returnMeterImage") as File | null;

    if (!tripIdParam || !handoverId) {
      return NextResponse.json(
        { error: "Trip ID and Handover ID are required." },
        { status: 400 }
      );
    }
    if (!meterFile || meterFile.size === 0) {
      return NextResponse.json(
        { error: "Return meter photo is required." },
        { status: 400 }
      );
    }

    const query = mongoose.Types.ObjectId.isValid(tripIdParam)
      ? { _id: tripIdParam }
      : { tripId: tripIdParam };
    const trip = await Trip.findOne(query);

    if (!trip || trip.tripStatus !== "ACTIVE") {
      return NextResponse.json(
        { error: "Active trip not found." },
        { status: 404 }
      );
    }

    const target = (trip.handovers || []).find(
      (h) => h.handoverId === handoverId && h.status === "HANDED_OVER"
    );
    if (!target) {
      return NextResponse.json(
        { error: "Open handover record not found." },
        { status: 404 }
      );
    }

    const vehicle = await Vehicle.findById(trip.vehicleId).lean();
    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    }

    const now = new Date();

    // Upload return meter photo
    const meterBuffer = Buffer.from(await meterFile.arrayBuffer());
    const uploadedMeter = await uploadImageToStorage({
      buffer: meterBuffer,
      fileName: meterFile.name || `handover-return-${handoverId}.jpg`,
      mimeType: meterFile.type || "image/jpeg",
      imageType: "HANDOVER_RETURN",
      vehicleCode: vehicle.vehicleNumber,
      tripId: trip.tripId,
    });

    const returnImageDoc = await ImageRecord.create({
      tripId: trip._id,
      vehicleId: vehicle._id,
      driverId: trip.driverId,
      imageType: "HANDOVER_RETURN",
      googleDriveFileId: uploadedMeter.fileId,
      storageProvider: uploadedMeter.storageProvider,
      fileName: uploadedMeter.fileName,
      mimeType: uploadedMeter.mimeType,
      fileSize: uploadedMeter.fileSize,
      uploadedAt: now,
    });

    // Optional return damage photos (up to 3)
    const damageFiles = formData
      .getAll("returnDamageImages")
      .filter((f): f is File => f instanceof File && f.size > 0)
      .slice(0, 3);

    const damageImageIds: mongoose.Types.ObjectId[] = [];
    for (let i = 0; i < damageFiles.length; i++) {
      const df = damageFiles[i];
      const buf = Buffer.from(await df.arrayBuffer());
      const up = await uploadImageToStorage({
        buffer: buf,
        fileName: df.name || `handover-damage-${handoverId}-${i + 1}.jpg`,
        mimeType: df.type || "image/jpeg",
        imageType: "HANDOVER_DAMAGE",
        vehicleCode: vehicle.vehicleNumber,
        tripId: trip.tripId,
      });
      const dmgDoc = await ImageRecord.create({
        tripId: trip._id,
        vehicleId: vehicle._id,
        driverId: trip.driverId,
        imageType: "HANDOVER_DAMAGE",
        googleDriveFileId: up.fileId,
        storageProvider: up.storageProvider,
        fileName: up.fileName,
        mimeType: up.mimeType,
        fileSize: up.fileSize,
        uploadedAt: now,
      });
      damageImageIds.push(dmgDoc._id as mongoose.Types.ObjectId);
    }

    target.status = "RETURNED";
    target.returnedAt = now;
    target.returnOdometer =
      returnOdometer !== undefined && Number.isFinite(returnOdometer)
        ? returnOdometer
        : undefined;
    target.returnImageId = returnImageDoc._id as mongoose.Types.ObjectId;
    target.returnDamageNote = returnDamageNote;
    target.returnDamageImageIds = damageImageIds;

    trip.markModified("handovers");
    await trip.save();

    await recordAudit({
      actorType: "DRIVER",
      actorId: trip.driverId,
      action: "TRIP_HANDOVER_RETURN",
      recordType: "TRIP",
      recordId: trip.tripId,
      updatedValues: {
        handoverId,
        returnOdometer,
        hasDamageReport: Boolean(returnDamageNote || damageImageIds.length > 0),
        damagePhotoCount: damageImageIds.length,
      },
    });

    return NextResponse.json({
      message: "Vehicle received back. Your original trip is continuing.",
    });
  } catch (err) {
    console.error("POST /api/trips/handover/return error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record return" },
      { status: 500 }
    );
  }
}

