import { AuditLog } from "@/models/AuditLog";
import mongoose from "mongoose";

interface LogAuditParams {
  actorType: "DRIVER" | "ADMIN" | "SYSTEM";
  actorId?: string | mongoose.Types.ObjectId;
  actorName?: string;
  action: string;
  recordType: "TRIP" | "VEHICLE" | "DRIVER" | "SETTING" | "AUTH" | "IMAGE";
  recordId?: string;
  previousValues?: Record<string, unknown>;
  updatedValues?: Record<string, unknown>;
  reason?: string;
}

export async function recordAudit(params: LogAuditParams): Promise<void> {
  try {
    await AuditLog.create({
      ...params,
      actorId: params.actorId ? new mongoose.Types.ObjectId(String(params.actorId)) : undefined,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error("Failed to record audit log:", err);
  }
}

