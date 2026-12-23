import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Setting } from "@/models/Setting";
import { recordAudit } from "@/lib/audit";

const updateSettingSchema = z.object({
  vehicleTypes: z.array(z.string().min(1).max(50)).min(1).optional(),
  requireOdometerPhoto: z.boolean().optional(),
  maxImageSizeMb: z.coerce.number().min(1).max(25).optional(),
  companyName: z.string().min(2).max(100).optional(),
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    let setting = await Setting.findOne({ key: "GLOBAL" }).lean();
    if (!setting) {
      setting = (await Setting.create({ key: "GLOBAL" })).toObject();
    }
    return NextResponse.json({ setting });
  } catch (err) {
    console.error("GET /api/admin/settings error:", err);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const body = await req.json();
    const parsed = updateSettingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const setting = await Setting.findOneAndUpdate(
      { key: "GLOBAL" },
      { $set: parsed.data },
      { new: true, upsert: true }
    );

    await recordAudit({
      actorType: "ADMIN",
      actorId: session.userId,
      actorName: session.fullName,
      action: "SETTINGS_UPDATED",
      recordType: "SETTING",
      recordId: "GLOBAL",
      updatedValues: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json({ setting });
  } catch (err) {
    console.error("PATCH /api/admin/settings error:", err);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}

