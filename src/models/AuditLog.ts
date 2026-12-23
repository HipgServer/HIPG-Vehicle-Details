import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IAuditLog extends Document {
  actorType: "DRIVER" | "ADMIN" | "SYSTEM";
  actorId?: Types.ObjectId;
  actorName?: string;
  action: string;
  recordType: "TRIP" | "VEHICLE" | "DRIVER" | "SETTING" | "AUTH" | "IMAGE";
  recordId?: string;
  previousValues?: Record<string, unknown>;
  updatedValues?: Record<string, unknown>;
  reason?: string;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorType: {
      type: String,
      enum: ["DRIVER", "ADMIN", "SYSTEM"],
      required: true,
      index: true,
    },
    actorId: { type: Schema.Types.ObjectId },
    actorName: { type: String, trim: true },
    action: { type: String, required: true, index: true },
    recordType: {
      type: String,
      enum: ["TRIP", "VEHICLE", "DRIVER", "SETTING", "AUTH", "IMAGE"],
      required: true,
      index: true,
    },
    recordId: { type: String, index: true },
    previousValues: { type: Schema.Types.Mixed },
    updatedValues: { type: Schema.Types.Mixed },
    reason: { type: String, trim: true },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

export const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

