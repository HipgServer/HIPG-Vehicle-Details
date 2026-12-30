"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { FileDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatColomboTime } from "@/lib/time";

interface ReportTrip {
  _id: string;
  tripId: string;
  tripDate: string;
  tripStartTimestamp: string;
  closureTimestamp?: string;
  tripStatus: string;
  startFuelPercentage: number;
  endFuelPercentage?: number;
  startOdometer: number;
  endOdometer?: number;
  distanceTravelled?: number;
  fuelAdded?: boolean;
  fuelQuantity?: number;
  cleaningStatus?: string;
  startVehicleCondition?: string;
  vehicleCondition?: string;
  closureMethod?: string;
  vehicleId: {
    vehicleNumber: string;
    vehicleType: string;
    tankCapacity?: number;
    vendor?: string;
  } | null;
  driverId: { fullName: string; employeeId: string } | null;
  completedBy?: { fullName: string } | null;
}

interface ReportResponse {
  trips: ReportTrip[];
  dailyChart: Array<{ date: string; trips: number; distance: number; fuelAdded: number }>;
  summary: {
    totalTrips: number;
    completedTrips: number;
    activeTrips: number;
    crossDriverTrips: number;
    totalDistance: number;
    totalFuelAddedLitres: number;
    needsWashCount: number;
    maintenanceIssuesCount: number;
  };
}

const REPORT_TYPES = [
  "Daily Vehicle Usage Report",
  "Monthly Vehicle Usage Report",
  "Driver Trip Report",
  "Vehicle Trip History",
  "Fuel Management Report",
  "Fuel Level Comparison Report",
  "Odometer and Distance Report",
  "Vehicle Cleaning Report",
  "Maintenance Report",
  "Cross-Driver Trip Completion Report",
] as const;

export default function AdminReportsPage() {
  const [reportType, setReportType] = useState<string>(REPORT_TYPES[0]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        const res = await fetch(`/api/admin/reports?${params.toString()}`);
        if (res.ok) {
          setData(await res.json());
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [from, to]);

  const filteredTrips = (data?.trips || []).filter((t) => {
    if (reportType === "Cross-Driver Trip Completion Report") {
      return t.closureMethod === "COMPLETED_BY_NEXT_DRIVER";
    }
    if (reportType === "Vehicle Cleaning Report") {
      return Boolean(t.cleaningStatus);
    }
    if (reportType === "Maintenance Report") {
      return (
        t.vehicleCondition &&
        t.vehicleCondition !== "Good"
      );
    }
    if (reportType === "Fuel Management Report") {
      return t.fuelAdded;
    }
    return true;
  });

  const exportPDF = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`FleetLog QR - ${reportType}`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()} (Asia/Colombo)`, 14, 21);

    autoTable(doc, {
      startY: 26,
      head: [
        [
          "Trip ID",
          "Date",
          "Taken Time",
          "End Time",
          "Vehicle",
          "Vendor",
          "Driver",
          "Fuel (S->E)",
          "Fuel Added",
          "Dist (km)",
          "Cleaning",
          "Condition",
        ],
      ],
      body: filteredTrips.map((t) => {
        const tankCap = t.vehicleId?.tankCapacity || 0;
        const addedPct =
          t.fuelQuantity && tankCap > 0
            ? ` (+${Math.round((t.fuelQuantity / tankCap) * 100)}%)`
            : "";
        return [
          t.tripId,
          t.tripDate,
          t.tripStartTimestamp ? formatColomboTime(t.tripStartTimestamp) : "-",
          t.closureTimestamp ? formatColomboTime(t.closureTimestamp) : "-",
          t.vehicleId?.vehicleNumber || "-",
          t.vehicleId?.vendor || "-",
          t.driverId?.fullName || "-",
          `${t.startFuelPercentage}% -> ${t.endFuelPercentage ?? "-"}%`,
          t.fuelQuantity ? `${t.fuelQuantity} L${addedPct}` : "0 L",
          String(t.distanceTravelled ?? "-"),
          t.cleaningStatus || "-",
          t.vehicleCondition || "-",
        ];
      }),
    });

    doc.save(`${reportType.toLowerCase().replace(/\s+/g, "-")}.pdf`);
  };

  const exportExcel = () => {
    const rows = filteredTrips.map((t) => {
      const tankCap = t.vehicleId?.tankCapacity || 0;
      const addedPct =
        t.fuelQuantity && tankCap > 0
          ? Math.round((t.fuelQuantity / tankCap) * 100)
          : 0;
      return {
        "Trip ID": t.tripId,
        Date: t.tripDate,
        "Taken Time (SL)": t.tripStartTimestamp
          ? formatColomboTime(t.tripStartTimestamp)
          : "-",
        "End / Closed Time (SL)": t.closureTimestamp
          ? formatColomboTime(t.closureTimestamp)
          : "-",
        Vehicle: t.vehicleId?.vehicleNumber || "-",
        Type: t.vehicleId?.vehicleType || "-",
        Vendor: t.vehicleId?.vendor || "-",
        "Original Driver": t.driverId?.fullName || "-",
        "Completed By": t.completedBy?.fullName || t.driverId?.fullName || "-",
        Status: t.tripStatus,
        "Closure Method": t.closureMethod || "-",
        "Start Fuel %": t.startFuelPercentage,
        "End Fuel %": t.endFuelPercentage ?? "",
        "Fuel Added (L)": t.fuelQuantity ?? 0,
        "Fuel Added (% of Tank)": addedPct,
        "Start Odometer": t.startOdometer,
        "End Odometer": t.endOdometer ?? "",
        "Distance (km)": t.distanceTravelled ?? "",
        Cleaning: t.cleaningStatus || "-",
        "Pre-Trip Condition": t.startVehicleCondition || "-",
        "End Condition": t.vehicleCondition || "-",
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    XLSX.writeFile(wb, `${reportType.toLowerCase().replace(/\s+/g, "-")}.xlsx`);
  };

  return (
    <AdminShell
      title="Reports & Analytics"
      subtitle="Generate fleet usage, fuel, odometer, cleaning, maintenance, and cross-driver reports"
    >
      <Card>
        <CardContent className="p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <Label>Report Type</Label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {REPORT_TYPES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>From Date</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>To Date</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={exportPDF}>
              <FileDown className="h-4 w-4" />
              PDF
            </Button>
            <Button className="flex-1" onClick={exportExcel}>
              <FileSpreadsheet className="h-4 w-4" />
              Excel
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading || !data ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Total Trips</p>
                <p className="text-2xl font-extrabold text-[#0f294a]">
                  {data.summary.totalTrips}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Total Distance</p>
                <p className="text-2xl font-extrabold text-emerald-700">
                  {data.summary.totalDistance} km
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Fuel Added</p>
                <p className="text-2xl font-extrabold text-sky-700">
                  {data.summary.totalFuelAddedLitres} L
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Cross-Driver Closed</p>
                <p className="text-2xl font-extrabold text-purple-700">
                  {data.summary.crossDriverTrips}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daily Distance & Trip Volume</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="distance" name="Distance (km)" fill="#0f294a" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="fuelAdded" name="Fuel Added (L)" fill="#0284c7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Data Table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {reportType} ({filteredTrips.length} records)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Trip ID</th>
                    <th className="px-4 py-3">Date & Taken Time</th>
                    <th className="px-4 py-3">Vehicle / Vendor</th>
                    <th className="px-4 py-3">Driver</th>
                    <th className="px-4 py-3">Fuel (Start → End)</th>
                    <th className="px-4 py-3">Fuel Added</th>
                    <th className="px-4 py-3">Distance</th>
                    <th className="px-4 py-3">Cleaning</th>
                    <th className="px-4 py-3">Condition</th>
                    <th className="px-4 py-3">Closure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrips.map((t) => {
                    const tankCap = t.vehicleId?.tankCapacity || 0;
                    const addedPct =
                      t.fuelQuantity && tankCap > 0
                        ? Math.round((t.fuelQuantity / tankCap) * 100)
                        : 0;
                    return (
                      <tr key={t._id}>
                        <td className="px-4 py-2.5 font-mono font-bold">{t.tripId}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-semibold">{t.tripDate}</div>
                          <div className="text-[11px] text-slate-500">
                            In: {t.tripStartTimestamp ? formatColomboTime(t.tripStartTimestamp) : "—"}
                            {t.closureTimestamp && (
                              <> • Out: {formatColomboTime(t.closureTimestamp)}</>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-bold">{t.vehicleId?.vehicleNumber}</div>
                          {t.vehicleId?.vendor && (
                            <div className="text-[11px] text-slate-500">
                              {t.vehicleId.vendor}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5">{t.driverId?.fullName}</td>
                        <td className="px-4 py-2.5 font-mono">
                          {t.startFuelPercentage}% → {t.endFuelPercentage ?? "—"}%
                        </td>
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                          {t.fuelQuantity ? (
                            <span>
                              {t.fuelQuantity} L{" "}
                              {addedPct > 0 && (
                                <span className="text-[#1565d8] font-bold">
                                  (+{addedPct}%)
                                </span>
                              )}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          {t.distanceTravelled ?? "—"} km
                        </td>
                        <td className="px-4 py-2.5">{t.cleaningStatus || "—"}</td>
                        <td className="px-4 py-2.5">{t.vehicleCondition || "—"}</td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={
                              t.closureMethod === "COMPLETED_BY_NEXT_DRIVER"
                                ? "warning"
                                : "outline"
                            }
                          >
                            {t.closureMethod || t.tripStatus}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </AdminShell>
  );
}

