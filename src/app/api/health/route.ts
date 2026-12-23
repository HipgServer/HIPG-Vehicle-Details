import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { formatColomboDate, formatColomboTime } from "@/lib/time";

export async function GET() {
  try {
    await connectDB();
    const now = new Date();
    return NextResponse.json({
      ok: true,
      db: "connected",
      colomboDate: formatColomboDate(now),
      colomboTime: formatColomboTime(now),
      utc: now.toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Database error" },
      { status: 500 }
    );
  }
}

