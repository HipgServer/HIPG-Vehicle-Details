import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDriver extends Document {
  fullName: string;
  employeeId: string;
  phone: string;
  department: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: Date;
  updatedAt: Date;
}

const DriverSchema = new Schema<IDriver>(
  {
    fullName: { type: String, required: true, trim: true },
    employeeId: { type: String, required: true, unique: true, trim: true, uppercase: true },
    phone: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true, default: "Operations" },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
  },
  { timestamps: true }
);

DriverSchema.index({ fullName: "text", employeeId: "text" });

export const Driver: Model<IDriver> =
  mongoose.models.Driver || mongoose.model<IDriver>("Driver", DriverSchema);

