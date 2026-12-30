import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Driver } from "@/models/Driver";
import { getDriverSession } from "@/lib/auth";

export async function GET() {
  const session = await getDriverSession();
  if (!session) {
    return NextResponse.json({ driver: null }, { status: 200 });
  }

  try {
    await connectDB();
    const driver = await Driver.findById(session.driverId)
      .select("_id fullName employeeId username phone department status")
      .lean();

    if (!driver || driver.status !== "ACTIVE") {
      return NextResponse.json({ driver: null }, { status: 200 });
    }

    return NextResponse.json({
      driver: {
        _id: String(driver._id),
        fullName: driver.fullName,
        employeeId: driver.employeeId,
        username: driver.username || driver.phone,
        phone: driver.phone,
        department: driver.department,
      },
    });
  } catch {
    return NextResponse.json({ driver: null }, { status: 200 });
  }
}

