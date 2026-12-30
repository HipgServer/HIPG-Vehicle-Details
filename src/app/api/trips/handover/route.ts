import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Trip } from "@/models/Trip";
import { Vehicle } from "@/models/Vehicle";
import { Driver } from "@/models/Driver";
import { ImageRecord } from "@/models/ImageRecord";
import { uploadImageToStorage } from "@/lib/google-drive";
import { recordAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`trip-handover:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const formData = await req.formData();

    const tripIdParam = String(formData.get("tripId") || "").trim();
    const toDriverIdParam = String(formData.get("toDriverId") || "").trim();
    const toExternalName = String(formData.get("toExternalName") || "").trim();
    const specialNote = String(formData.get("specialNote") || "").trim();
    const handoverOdometerRaw = formData.get("handoverOdometer");
    const handoverOdometer =
      handoverOdometerRaw !== null && String(handoverOdometerRaw).trim() !== ""
        ? Number(handoverOdometerRaw)
        : undefined;
    const meterFile = formData.get("handoverMeterImage") as File | null;

    if (!tripIdParam) {
      return NextResponse.json({ error: "Trip ID is required." }, { status: 400 });
    }
    if (!toDriverIdParam && !toExternalName) {
      return NextResponse.json(
        { error: "Select a driver or enter the person's name." },
        { status: 400 }
      );
    }
    if (!meterFile || meterFile.size === 0) {
      return NextResponse.json(
        { error: "Handover meter photo is required." },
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

    const openHandover = (trip.handovers || []).find((h) => h.status === "HANDED_OVER");
    if (openHandover) {
      return NextResponse.json(
        { error: "This vehicle is already handed over. Receive it back first." },
        { status: 409 }
      );
    }

    let receiverLabel = toExternalName;
    let toDriverObjId: mongoose.Types.ObjectId | null = null;
    if (toDriverIdParam && mongoose.Types.ObjectId.isValid(toDriverIdParam)) {
      const targetDriver = await Driver.findById(toDriverIdParam).lean();
      if (targetDriver) {
        toDriverObjId = targetDriver._id as mongoose.Types.ObjectId;
        receiverLabel = `${targetDriver.fullName} (${targetDriver.employeeId})`;
      }
    }

    const vehicle = await Vehicle.findById(trip.vehicleId).lean();
    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    }

    const now = new Date();
    const handoverId = `HO-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const buffer = Buffer.from(await meterFile.arrayBuffer());
    const uploaded = await uploadImageToStorage({
      buffer,
      fileName: meterFile.name || `handover-${handoverId}.jpg`,
      mimeType: meterFile.type || "image/jpeg",
      imageType: "HANDOVER_OUT",
      vehicleCode: vehicle.vehicleNumber,
      tripId: trip.tripId,
    });

    const imageDoc = await ImageRecord.create({
      tripId: trip._id,
      vehicleId: vehicle._id,
      driverId: trip.driverId,
      imageType: "HANDOVER_OUT",
      googleDriveFileId: uploaded.fileId,
      storageProvider: uploaded.storageProvider,
      fileName: uploaded.fileName,
      mimeType: uploaded.mimeType,
      fileSize: uploaded.fileSize,
      uploadedAt: now,
    });

    trip.handovers = trip.handovers || [];
    trip.handovers.push({
      handoverId,
      status: "HANDED_OVER",
      toDriverId: toDriverObjId,
      toExternalName: toDriverObjId ? "" : toExternalName,
      specialNote,
      handedOverAt: now,
      handoverOdometer:
        handoverOdometer !== undefined && Number.isFinite(handoverOdometer)
          ? handoverOdometer
          : undefined,
      handoverImageId: imageDoc._id as mongoose.Types.ObjectId,
    });

    await trip.save();

    await recordAudit({
      actorType: "DRIVER",
      actorId: trip.driverId,
      actorName: `Handed over to ${receiverLabel}`,
      action: "TRIP_HANDOVER_OUT",
      recordType: "TRIP",
      recordId: trip.tripId,
      updatedValues: {
        handoverId,
        receiver: receiverLabel,
        handoverOdometer,
        specialNote,
      },
    });

    return NextResponse.json(
      {
        handoverId,
        message: `Vehicle handed over to ${receiverLabel}. Your trip remains active.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/trips/handover error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record handover" },
      { status: 500 }
    );
  }
}

