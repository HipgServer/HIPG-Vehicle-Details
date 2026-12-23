import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Driver } from "@/models/Driver";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`drivers-active:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    await connectDB();
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const filter: Record<string, unknown> = { status: "ACTIVE" };
    if (q) {
      filter.$or = [
        { fullName: { $regex: q, $options: "i" } },
        { employeeId: { $regex: q, $options: "i" } },
      ];
    }

    const drivers = await Driver.find(filter)
      .select("_id fullName employeeId department")
      .sort({ fullName: 1 })
      .limit(100)
      .lean();

    return NextResponse.json({ drivers });
  } catch (err) {
    console.error("GET /api/drivers/active error:", err);
    return NextResponse.json({ error: "Failed to load drivers" }, { status: 500 });
  }
}

