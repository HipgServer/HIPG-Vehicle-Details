import mongoose, { Schema, Document, Model, Types } from "mongoose";

export type ImageType =
  | "START_FUEL"
  | "END_FUEL"
  | "FUEL_RECEIPT"
  | "ODOMETER_START"
  | "ODOMETER_END"
  | "PRE_TRIP_CONDITION"
  | "VEHICLE_CONDITION"
  | "CLEANING"
  | "HANDOVER_OUT"
  | "HANDOVER_RETURN"
  | "HANDOVER_DAMAGE";

export interface IImageRecord extends Document {
  tripId: Types.ObjectId;
  vehicleId: Types.ObjectId;
  driverId?: Types.ObjectId;
  imageType: ImageType;
  googleDriveFileId: string;
  storageProvider: "GOOGLE_DRIVE" | "LOCAL_FALLBACK";
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: Date;
}

const ImageRecordSchema = new Schema<IImageRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: "Trip", required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true, index: true },
    driverId: { type: Schema.Types.ObjectId, ref: "Driver" },
    imageType: {
      type: String,
      enum: [
        "START_FUEL",
        "END_FUEL",
        "FUEL_RECEIPT",
        "ODOMETER_START",
        "ODOMETER_END",
        "PRE_TRIP_CONDITION",
        "VEHICLE_CONDITION",
        "CLEANING",
        "HANDOVER_OUT",
        "HANDOVER_RETURN",
        "HANDOVER_DAMAGE",
      ],
      required: true,
      index: true,
    },
    googleDriveFileId: { type: String, required: true },
    storageProvider: {
      type: String,
      enum: ["GOOGLE_DRIVE", "LOCAL_FALLBACK"],
      default: "GOOGLE_DRIVE",
    },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

export const ImageRecord: Model<IImageRecord> =
  mongoose.models.ImageRecord || mongoose.model<IImageRecord>("ImageRecord", ImageRecordSchema);

