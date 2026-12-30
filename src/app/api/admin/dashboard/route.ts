import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { Vehicle } from "@/models/Vehicle";
import { Driver } from "@/models/Driver";
import { Trip } from "@/models/Trip";
import { AuditLog } from "@/models/AuditLog";
import { getColomboTodayRange, formatColomboDate } from "@/lib/time";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { dateStr } = getColomboTodayRange();

    const [
      totalVehicles,
      totalDrivers,
      vehiclesInUse,
      availableVehicles,
      maintenanceVehicles,
      activeTripsCount,
      completedTodayCount,
      crossDriverCount,
      needsWashTrips,
      maintenanceAlertsTrips,
      activeTrips,
      recentCompletedTrips,
      vehicles,
      recentActivities,
      cleanedCount,
      washedCount,
      needWashCount,
      notCleanedCount,
    ] = await Promise.all([
      Vehicle.countDocuments({ status: { $ne: "INACTIVE" } }),
      Driver.countDocuments({ status: "ACTIVE" }),
      Vehicle.countDocuments({ status: "IN_USE" }),
      Vehicle.countDocuments({ status: "AVAILABLE" }),
      Vehicle.countDocuments({ status: "MAINTENANCE" }),
      Trip.countDocuments({ tripStatus: "ACTIVE" }),
      Trip.countDocuments({ tripStatus: "COMPLETED", tripDate: dateStr }),
      Trip.countDocuments({
        tripStatus: "COMPLETED",
        closureMethod: "COMPLETED_BY_NEXT_DRIVER",
      }),
      Trip.find({
        tripStatus: "COMPLETED",
        cleaningStatus: { $in: ["Need to Wash", "Not Cleaned"] },
      })
        .sort({ closureTimestamp: -1 })
        .limit(10)
        .populate("vehicleId", "vehicleNumber vehicleType")
        .populate("driverId", "fullName employeeId")
        .lean(),
      Trip.find({
        tripStatus: "COMPLETED",
        vehicleCondition: { $in: ["Damaged", "Requires Maintenance", "Minor Issue"] },
      })
        .sort({ closureTimestamp: -1 })
        .limit(10)
        .populate("vehicleId", "vehicleNumber vehicleType status")
        .populate("driverId", "fullName employeeId")
        .lean(),
      Trip.find({ tripStatus: "ACTIVE" })
        .sort({ tripStartTimestamp: -1 })
        .populate("vehicleId", "vehicleNumber vehicleType brand model")
        .populate("driverId", "fullName employeeId phone")
        .lean(),
      Trip.find({ tripStatus: "COMPLETED" })
        .sort({ closureTimestamp: -1 })
        .limit(10)
        .populate("vehicleId", "vehicleNumber vehicleType")
        .populate("driverId", "fullName employeeId")
        .populate("completedBy", "fullName employeeId")
        .lean(),
      Vehicle.find({ status: { $ne: "INACTIVE" } })
        .select("vehicleNumber vehicleType brand model status fuelType vendor sentForMaintenanceAt maintenanceNote")
        .sort({ vehicleNumber: 1 })
        .lean(),
      AuditLog.find().sort({ timestamp: -1 }).limit(15).lean(),
      Trip.countDocuments({ cleaningStatus: "Cleaned" }),
      Trip.countDocuments({ cleaningStatus: "Washed" }),
      Trip.countDocuments({ cleaningStatus: "Need to Wash" }),
      Trip.countDocuments({ cleaningStatus: "Not Cleaned" }),
    ]);

    // 7-day usage trend
    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 6);
    const weekTrips = await Trip.find({ tripStartTimestamp: { $gte: sevenDaysAgo } })
      .select("tripDate")
      .lean();

    const dayBuckets: Array<{ day: string; trips: number; dateKey: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateKey = formatColomboDate(d);
      const day = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Colombo",
        weekday: "short",
      }).format(d);
      dayBuckets.push({ day, dateKey, trips: 0 });
    }
    for (const wt of weekTrips) {
      const b = dayBuckets.find((x) => x.dateKey === wt.tripDate);
      if (b) b.trips += 1;
    }

    const totalCleaning = cleanedCount + washedCount + needWashCount + notCleanedCount;
    const cleaningStats = [
      {
        name: "Cleaned",
        value: cleanedCount,
        pct: totalCleaning ? Math.round((cleanedCount / totalCleaning) * 100) : 0,
        color: "#16a34a",
      },
      {
        name: "Washed",
        value: washedCount,
        pct: totalCleaning ? Math.round((washedCount / totalCleaning) * 100) : 0,
        color: "#1565d8",
      },
      {
        name: "Need to Wash",
        value: needWashCount + notCleanedCount,
        pct: totalCleaning
          ? Math.round(((needWashCount + notCleanedCount) / totalCleaning) * 100)
          : 0,
        color: "#f59e0b",
      },
    ];

    const fuelAlerts = await Trip.find({
      tripStatus: "COMPLETED",
      $or: [
        { endFuelPercentage: { $lte: 20 } },
        {
          fuelAdded: false,
          $expr: {
            $gt: [{ $subtract: ["$startFuelPercentage", "$endFuelPercentage"] }, 45],
          },
        },
      ],
    })
      .sort({ closureTimestamp: -1 })
      .limit(10)
      .populate("vehicleId", "vehicleNumber vehicleType")
      .populate("driverId", "fullName employeeId")
      .lean();

    const breakdownVehicles = vehicles.filter((v) => v.status === "MAINTENANCE");

    return NextResponse.json({
      stats: {
        totalVehicles,
        totalDrivers,
        vehiclesInUse,
        availableVehicles,
        maintenanceVehicles,
        activeTrips: activeTripsCount,
        completedTripsToday: completedTodayCount,
        unfinishedTrips: activeTripsCount,
        crossDriverCompleted: crossDriverCount,
        vehiclesNeedWashing: needsWashTrips.length,
        maintenanceAlerts: maintenanceAlertsTrips.length + maintenanceVehicles,
      },
      usageTrend: dayBuckets.map(({ day, trips }) => ({ day, trips })),
      cleaningStats,
      activeTrips,
      recentCompletedTrips,
      vehicles,
      breakdownVehicles,
      recentActivities,
      fuelAlerts,
      maintenanceAlerts: maintenanceAlertsTrips,
      needsWashTrips,
    });
  } catch (err) {
    console.error("GET /api/admin/dashboard error:", err);
    return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500 });
  }
}
