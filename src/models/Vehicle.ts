import mongoose, { Schema, Document, Model, Types } from "mongoose";

export type VehicleStatus = "AVAILABLE" | "IN_USE" | "MAINTENANCE" | "INACTIVE";
export type FuelType = "Diesel" | "Petrol" | "Electric" | "Hybrid" | "CNG";

export interface IVehicle {
  _id: Types.ObjectId;
  vehicleNumber: string;
  vehicleType: string;
  brand: string;
  model: string;
  fuelType: FuelType;
  tankCapacity: number;
  vendor?: string;
  description?: string;
  notes?: string;
  qrTokenHash: string;
  qrTokenEncrypted?: string;
  qrTokenLastRotatedAt?: Date;
  status: VehicleStatus;
  activeTripId?: Types.ObjectId | null;
  sentForMaintenanceAt?: Date | null;
  maintenanceNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const VehicleSchema = new Schema<IVehicle>(
  {
    vehicleNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    vehicleType: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    fuelType: {
      type: String,
      enum: ["Diesel", "Petrol", "Electric", "Hybrid", "CNG"],
      required: true,
      default: "Diesel",
    },
    tankCapacity: { type: Number, required: true, min: 1 },
    vendor: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    qrTokenHash: { type: String, required: true, unique: true, index: true },
    qrTokenEncrypted: { type: String },
    qrTokenLastRotatedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ["AVAILABLE", "IN_USE", "MAINTENANCE", "INACTIVE"],
      default: "AVAILABLE",
      index: true,
    },
    activeTripId: { type: Schema.Types.ObjectId, ref: "Trip", default: null },
    sentForMaintenanceAt: { type: Date, default: null },
    maintenanceNote: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

export const Vehicle: Model<IVehicle> =
  mongoose.models.Vehicle || mongoose.model<IVehicle>("Vehicle", VehicleSchema);

