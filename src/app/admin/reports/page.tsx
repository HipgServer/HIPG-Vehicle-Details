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

function formatDurationHours(startIso?: string, endIso?: string): string {
  if (!startIso) return "—";
  if (!endIso) return "Active";
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const hrs = ms / 3_600_000;
  if (hrs >= 1) {
    const rounded = Math.round(hrs * 10) / 10;
    return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)} Hrs`;
  }
  const mins = Math.max(1, Math.round(ms / 60_000));
  return `${(hrs).toFixed(2)} Hrs (${mins}m)`;
}

function getDurationHoursNum(startIso?: string, endIso?: string): number {
  if (!startIso || !endIso) return 0;
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return ms / 3_600_000;
}

function toDateInputStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function AdminReportsPage() {
  const [reportType, setReportType] = useState<string>(REPORT_TYPES[0]);
  const [vehicleId, setVehicleId] = useState("ALL");
  const [vehiclesList, setVehiclesList] = useState<
    Array<{ _id: string; vehicleNumber: string; vehicleType: string; vendor?: string }>
  >([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/vehicles")
      .then((r) => (r.ok ? r.json() : { vehicles: [] }))
      .then((j) => setVehiclesList(j.vehicles || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        if (vehicleId && vehicleId !== "ALL") params.set("vehicleId", vehicleId);
        const res = await fetch(`/api/admin/reports?${params.toString()}`);
        if (res.ok) {
          setData(await res.json());
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [from, to, vehicleId]);

  const applyQuickRange = (mode: "all" | "today" | "week" | "month") => {
    const now = new Date();
    if (mode === "all") {
      setFrom("");
      setTo("");
    } else if (mode === "today") {
      const s = toDateInputStr(now);
      setFrom(s);
      setTo(s);
    } else if (mode === "week") {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setFrom(toDateInputStr(start));
      setTo(toDateInputStr(now));
    } else {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setFrom(toDateInputStr(start));
      setTo(toDateInputStr(now));
    }
  };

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
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Deep Navy Header Banner
    doc.setFillColor(11, 31, 58);
    doc.rect(0, 0, pageWidth, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.setFont("helvetica", "bold");
    doc.text(`FleetLog QR — ${reportType}`, 14, 11);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(191, 219, 254);
    const dateRangeLabel =
      from || to ? `Period: ${from || "Start"} to ${to || "Today"}` : "Period: All Records";
    doc.text(
      `${dateRangeLabel}   |   Generated: ${new Date().toLocaleString()} (Asia/Colombo)`,
      14,
      19
    );

    // Compact KPI Summary Bar
    const completedCnt = filteredTrips.filter((t) => t.tripStatus === "COMPLETED").length;
    const totalDist = filteredTrips.reduce((s, t) => s + (t.distanceTravelled || 0), 0);
    const totalFuel = filteredTrips.reduce((s, t) => s + (t.fuelQuantity || 0), 0);
    const totalHrs = filteredTrips.reduce(
      (s, t) => s + getDurationHoursNum(t.tripStartTimestamp, t.closureTimestamp),
      0
    );

    const kpis = [
      { label: "TOTAL TRIPS", value: String(filteredTrips.length) },
      { label: "COMPLETED", value: String(completedCnt) },
      { label: "TOTAL HOURS", value: `${totalHrs.toFixed(1)} Hrs` },
      { label: "TOTAL DISTANCE", value: `${totalDist.toLocaleString()} km` },
      { label: "FUEL ADDED", value: `${totalFuel.toLocaleString()} L` },
    ];
    const boxW = (pageWidth - 28 - 12) / 5;
    kpis.forEach((k, i) => {
      const x = 14 + i * (boxW + 3);
      doc.setFillColor(244, 247, 252);
      doc.setDrawColor(219, 234, 254);
      doc.roundedRect(x, 31, boxW, 14, 2, 2, "FD");
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(7);
      doc.setFont("helvetica", "bold");
      doc.text(k.label, x + 4, 36);
      doc.setTextColor(11, 31, 58);
      doc.setFontSize(11);
      doc.text(k.value, x + 4, 42);
    });

    autoTable(doc, {
      startY: 50,
      margin: { left: 14, right: 14, bottom: 16 },
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: { top: 3.2, right: 2.5, bottom: 3.2, left: 2.5 },
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [21, 101, 216],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
        halign: "left",
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 33, fontStyle: "bold" }, // Trip ID
        1: { cellWidth: 21 }, // Date
        2: { cellWidth: 22 }, // Taken Time
        3: { cellWidth: 22 }, // End Time
        4: { cellWidth: 19, halign: "center", fontStyle: "bold" }, // Duration
        5: { cellWidth: 22, fontStyle: "bold" }, // Vehicle
        6: { cellWidth: 24 }, // Vendor
        7: { cellWidth: 33 }, // Driver
        8: { cellWidth: 27, halign: "center" }, // Fuel (S -> E)
        9: { cellWidth: 26, halign: "center" }, // Fuel Added
        10: { cellWidth: 20, halign: "right", fontStyle: "bold" }, // Dist (km)
      },
      head: [
        [
          "Trip ID",
          "Date",
          "Taken Time",
          "End Time",
          "Duration",
          "Vehicle",
          "Vendor",
          "Driver",
          "Fuel (S -> E)",
          "Fuel Added",
          "Dist (km)",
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
          formatDurationHours(t.tripStartTimestamp, t.closureTimestamp),
          t.vehicleId?.vehicleNumber || "-",
          t.vehicleId?.vendor || "-",
          t.driverId?.fullName || "-",
          `${t.startFuelPercentage}% -> ${t.endFuelPercentage !== undefined ? `${t.endFuelPercentage}%` : "-"}`,
          t.fuelQuantity ? `${t.fuelQuantity} L${addedPct}` : "0 L",
          t.distanceTravelled !== undefined ? String(t.distanceTravelled) : "-",
        ];
      }),
      didDrawPage: () => {
        const pageNum = doc.getNumberOfPages();
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `FleetLog QR — Vehicle Daily Log Report`,
          14,
          pageHeight - 7
        );
        doc.text(
          `Page ${pageNum}`,
          pageWidth - 26,
          pageHeight - 7
        );
      },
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
        "End Time (SL)": t.closureTimestamp
          ? formatColomboTime(t.closureTimestamp)
          : "-",
        Duration: formatDurationHours(t.tripStartTimestamp, t.closureTimestamp),
        "Duration (Hrs)": Number(
          getDurationHoursNum(t.tripStartTimestamp, t.closureTimestamp).toFixed(2)
        ),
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
        <CardContent className="p-4 space-y-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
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
              <Label>Vehicle Filter</Label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">All Vehicles</option>
                {vehiclesList.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.vehicleNumber} ({v.vehicleType})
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
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-500">Quick Summary:</span>
            <Button variant="outline" size="sm" onClick={() => applyQuickRange("all")}>
              All Time
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyQuickRange("today")}>
              Today
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyQuickRange("week")}>
              This Week
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyQuickRange("month")}>
              This Month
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
                <p className="text-xs text-slate-500">Total Hours</p>
                <p className="text-2xl font-extrabold text-purple-700">
                  {filteredTrips
                    .reduce(
                      (s, t) =>
                        s + getDurationHoursNum(t.tripStartTimestamp, t.closureTimestamp),
                      0
                    )
                    .toFixed(1)}{" "}
                  Hrs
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
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Taken Time</th>
                    <th className="px-4 py-3">End Time</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3">Vehicle / Vendor</th>
                    <th className="px-4 py-3">Driver</th>
                    <th className="px-4 py-3">Fuel (S → E)</th>
                    <th className="px-4 py-3">Fuel Added</th>
                    <th className="px-4 py-3 text-right">Distance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrips.map((t) => {
                    const tankCap = t.vehicleId?.tankCapacity || 0;
                    const addedPct =
                      t.fuelQuantity && tankCap > 0
                        ? Math.round((t.fuelQuantity / tankCap) * 100)
                        : 0;
                    const duration = formatDurationHours(
                      t.tripStartTimestamp,
                      t.closureTimestamp
                    );
                    return (
                      <tr key={t._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-bold text-[#0b1f3a] whitespace-nowrap">
                          {t.tripId}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">{t.tripDate}</td>
                        <td className="px-4 py-3 whitespace-nowrap font-mono">
                          {t.tripStartTimestamp
                            ? formatColomboTime(t.tripStartTimestamp)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-600">
                          {t.closureTimestamp
                            ? formatColomboTime(t.closureTimestamp)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge
                            variant={duration === "Active" ? "warning" : "info"}
                            className="font-mono"
                          >
                            {duration}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#0b1f3a]">
                            {t.vehicleId?.vehicleNumber}
                          </div>
                          {t.vehicleId?.vendor && (
                            <div className="text-[11px] text-slate-500">
                              {t.vehicleId.vendor}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {t.driverId?.fullName}
                        </td>
                        <td className="px-4 py-3 font-mono whitespace-nowrap">
                          {t.startFuelPercentage}% →{" "}
                          {t.endFuelPercentage !== undefined
                            ? `${t.endFuelPercentage}%`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono whitespace-nowrap">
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
                        <td className="px-4 py-3 font-mono font-bold text-right whitespace-nowrap">
                          {t.distanceTravelled !== undefined
                            ? `${t.distanceTravelled} km`
                            : "—"}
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

