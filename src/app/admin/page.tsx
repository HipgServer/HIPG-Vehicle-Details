"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Truck,
  Users,
  Activity,
  CheckCircle2,
  Loader2,
  Wrench,
} from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { formatColomboDateTime } from "@/lib/time";

interface DashboardData {
  stats: {
    totalVehicles: number;
    totalDrivers: number;
    vehiclesInUse: number;
    availableVehicles: number;
    maintenanceVehicles: number;
    activeTrips: number;
    completedTripsToday: number;
    unfinishedTrips: number;
    crossDriverCompleted: number;
    vehiclesNeedWashing: number;
    maintenanceAlerts: number;
  };
  usageTrend: Array<{ day: string; trips: number }>;
  cleaningStats: Array<{ name: string; value: number; pct: number; color: string }>;
  activeTrips: Array<{
    _id: string;
    tripId: string;
    tripStartTimestamp: string;
    vehicleId: { vehicleNumber: string; vehicleType: string };
    driverId: { fullName: string; employeeId: string };
  }>;
  breakdownVehicles?: Array<{
    _id: string;
    vehicleNumber: string;
    vehicleType: string;
    brand: string;
    model: string;
    vendor?: string;
    sentForMaintenanceAt?: string | null;
    maintenanceNote?: string;
  }>;
  recentActivities: Array<{
    _id: string;
    action: string;
    actorName?: string;
    recordId?: string;
    timestamp: string;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/dashboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <AdminShell title="Dashboard">
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-[#1565d8]" />
        </div>
      </AdminShell>
    );
  }

  const s = data.stats;
  const topKpis = [
    {
      label: "Total Vehicles",
      value: s.totalVehicles,
      icon: Truck,
      bg: "bg-blue-100 text-[#1565d8]",
    },
    {
      label: "Total Drivers",
      value: s.totalDrivers,
      icon: Users,
      bg: "bg-sky-100 text-sky-700",
    },
    {
      label: "In Use",
      value: s.vehiclesInUse,
      icon: Activity,
      bg: "bg-emerald-100 text-emerald-700",
    },
    {
      label: "Completed Today",
      value: s.completedTripsToday,
      icon: CheckCircle2,
      bg: "bg-emerald-100 text-emerald-700",
    },
  ];

  const primaryCleanPct = data.cleaningStats[0]?.pct ?? 0;

  return (
    <AdminShell title="Dashboard">
      {/* Welcome Banner with Port Truck Watermark matching mockup */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#eaf2ff] via-[#f2f7ff] to-white border border-blue-100 p-6">
        <img
          src="/images/truck-hero.jpg"
          alt=""
          className="pointer-events-none hidden md:block absolute right-0 top-0 h-full w-1/2 object-cover opacity-20 [mask-image:linear-gradient(to_left,black,transparent)]"
        />
        <div className="relative z-10">
          <h2 className="text-2xl font-extrabold text-[#0b1f3a]">Dashboard</h2>
          <p className="text-sm text-slate-600">Welcome back, Admin!</p>
        </div>

        {/* 4 Primary KPI Cards */}
        <div className="relative z-10 mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {topKpis.map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="flex items-center gap-3.5 rounded-2xl bg-white/95 backdrop-blur p-4 shadow-sm border border-white"
              >
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${k.bg}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">{k.label}</p>
                  <p className="text-2xl font-extrabold text-[#0b1f3a] leading-tight">
                    {k.value}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Charts Row: Vehicle Usage Trend + Cleaning Status Donut */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-extrabold text-[#0b1f3a]">
              Vehicle Usage Trend
            </h3>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-[#1565d8]">
              This Week
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.usageTrend}>
                <defs>
                  <linearGradient id="usageBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1565d8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1565d8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" fontSize={12} axisLine={false} tickLine={false} />
                <YAxis fontSize={12} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="trips"
                  name="Trips"
                  stroke="#1565d8"
                  strokeWidth={2.5}
                  fill="url(#usageBlue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs flex flex-col">
          <h3 className="text-base font-extrabold text-[#0b1f3a] mb-2">
            Cleaning Status
          </h3>
          <div className="flex flex-1 items-center gap-4">
            <div className="relative h-40 w-40 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      data.cleaningStats.some((c) => c.value > 0)
                        ? data.cleaningStats
                        : [{ name: "No data", value: 1, color: "#e2e8f0" }]
                    }
                    dataKey="value"
                    innerRadius={48}
                    outerRadius={68}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {(data.cleaningStats.some((c) => c.value > 0)
                      ? data.cleaningStats
                      : [{ color: "#e2e8f0" }]
                    ).map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="text-xl font-extrabold text-[#0b1f3a]">
                  {primaryCleanPct}%
                </span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs flex-1">
              {data.cleaningStats.map((item) => (
                <div key={item.name} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                  <span className="font-bold text-[#0b1f3a]">{item.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Breakdown / Under Maintenance Vehicles Card */}
      <div className="rounded-3xl bg-white p-5 border border-red-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0b1f3a]">
            <Wrench className="h-4 w-4 text-red-600" />
            Breakdown / Under Maintenance Vehicles (
            {(data.breakdownVehicles || []).length})
          </h3>
          <Link
            href="/admin/vehicles"
            className="text-xs font-bold text-[#1565d8] hover:underline"
          >
            Manage Vehicles
          </Link>
        </div>

        {!data.breakdownVehicles || data.breakdownVehicles.length === 0 ? (
          <p className="py-5 text-center text-xs text-slate-500">
            No breakdown vehicles right now. All active vehicles are operational.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.breakdownVehicles.map((v) => {
              const daysOut = v.sentForMaintenanceAt
                ? Math.max(
                    0,
                    Math.floor(
                      (Date.now() - new Date(v.sentForMaintenanceAt).getTime()) /
                        86_400_000
                    )
                  )
                : null;
              return (
                <div
                  key={v._id}
                  className="rounded-2xl border border-red-200 bg-red-50/60 p-4 space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-red-900">
                        {v.vehicleNumber}
                      </p>
                      <p className="text-slate-600">
                        {v.vehicleType} • {v.brand} {v.model}
                      </p>
                    </div>
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
                      MAINTENANCE
                    </span>
                  </div>
                  {v.vendor && (
                    <p className="text-slate-700">
                      Vendor: <strong>{v.vendor}</strong>
                    </p>
                  )}
                  <p className="text-slate-700">
                    Sent for Repair:{" "}
                    <strong>
                      {v.sentForMaintenanceAt
                        ? formatColomboDateTime(v.sentForMaintenanceAt)
                        : "Date not set"}
                    </strong>
                    {daysOut !== null && (
                      <span className="ml-1 font-bold text-red-700">
                        ({daysOut} {daysOut === 1 ? "day" : "days"})
                      </span>
                    )}
                  </p>
                  <p className="text-slate-600">
                    Reason: {v.maintenanceNote || "No details provided"}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Grid: Active Trips + Recent Activity */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[#0b1f3a]">Active Trips</h3>
            <Link
              href="/admin/trips?status=ACTIVE"
              className="text-xs font-bold text-[#1565d8] hover:underline"
            >
              View All
            </Link>
          </div>

          {data.activeTrips.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No active trips right now.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.activeTrips.map((t) => (
                <Link
                  key={t._id}
                  href={`/admin/trips/${t._id}`}
                  className="flex items-center justify-between rounded-2xl bg-[#f4f7fc] p-3.5 hover:bg-blue-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-[#1565d8]">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0b1f3a]">
                        {t.vehicleId?.vehicleNumber} — {t.driverId?.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatColomboDateTime(t.tripStartTimestamp)}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-700">
                    Active
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-3">
          <h3 className="text-base font-extrabold text-[#0b1f3a]">Recent Activity</h3>
          <div className="space-y-2.5 max-h-60 overflow-y-auto">
            {data.recentActivities.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No recent activity.</p>
            ) : (
              data.recentActivities.slice(0, 6).map((a) => (
                <div
                  key={a._id}
                  className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#1565d8]" />
                    <span className="truncate font-semibold text-slate-800">
                      {a.action} {a.recordId ? `• ${a.recordId}` : ""}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatColomboDateTime(a.timestamp).split(" ")[1]}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
