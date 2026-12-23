import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Vehicle } from "@/models/Vehicle";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`vehicles-search:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const filter: Record<string, unknown> = { status: { $ne: "INACTIVE" } };
    if (q) {
      filter.$or = [
        { vehicleNumber: { $regex: q, $options: "i" } },
        { brand: { $regex: q, $options: "i" } },
        { model: { $regex: q, $options: "i" } },
      ];
    }

    const vehicles = await Vehicle.find(filter)
      .select("_id vehicleNumber vehicleType brand model status")
      .sort({ vehicleNumber: 1 })
      .limit(30)
      .lean();

    return NextResponse.json({ vehicles });
  } catch (err) {
    console.error("GET /api/vehicles/search error:", err);
    return NextResponse.json({ error: "Failed to search vehicles" }, { status: 500 });
  }
}

