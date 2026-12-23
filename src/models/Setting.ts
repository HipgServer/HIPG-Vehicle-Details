import mongoose, { Schema, Document, Model } from "mongoose";

export interface ISetting extends Document {
  key: string;
  vehicleTypes: string[];
  requireOdometerPhoto: boolean;
  maxImageSizeMb: number;
  companyName: string;
  updatedAt: Date;
}

const SettingSchema = new Schema<ISetting>(
  {
    key: { type: String, required: true, unique: true, default: "GLOBAL" },
    vehicleTypes: {
      type: [String],
      default: ["Prime Mover", "Car", "Van", "Bus", "Truck", "Other"],
    },
    requireOdometerPhoto: { type: Boolean, default: false },
    maxImageSizeMb: { type: Number, default: 10, min: 1, max: 25 },
    companyName: { type: String, default: "FleetLog QR" },
  },
  { timestamps: true }
);

export const Setting: Model<ISetting> =
  mongoose.models.Setting || mongoose.model<ISetting>("Setting", SettingSchema);

