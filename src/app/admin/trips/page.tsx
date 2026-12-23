"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  createColumnHelper,
} from "@tanstack/react-table";
import { Eye, Loader2, ArrowRightLeft } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatColomboDateTime } from "@/lib/time";

interface TripRow {
  _id: string;
  tripId: string;
  tripDate: string;
  tripStatus: string;
  tripStartTimestamp: string;
  actualEndTime?: string;
  closureTimestamp?: string;
  startFuelLevel: string;
  startFuelPercentage: number;
  endFuelLevel?: string;
  endFuelPercentage?: number;
  startOdometer: number;
  endOdometer?: number;
  distanceTravelled?: number;
  closureMethod?: string;
  vehicleId: { _id: string; vehicleNumber: string; vehicleType: string } | null;
  driverId: { _id: string; fullName: string; employeeId: string } | null;
  completedBy?: { _id: string; fullName: string; employeeId?: string } | null;
}

const columnHelper = createColumnHelper<TripRow>();

export default function AdminTripsPage() {
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("ALL");
  const [closureMethod, setClosureMethod] = useState("ALL");
  const [date, setDate] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (status !== "ALL") params.set("status", status);
        if (closureMethod !== "ALL") params.set("closureMethod", closureMethod);
        if (date) params.set("date", date);
        if (q) params.set("q", q);
        const res = await fetch(`/api/admin/trips?${params.toString()}`);
        if (res.ok) {
          const json = await res.json();
          setTrips(json.trips || []);
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [status, closureMethod, date, q]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("tripId", {
        header: "Trip ID",
        cell: (info) => (
          <span className="font-mono font-bold text-[#0f294a]">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor((row) => row.vehicleId?.vehicleNumber || "-", {
        id: "vehicle",
        header: "Vehicle",
        cell: (info) => <span className="font-bold">{info.getValue()}</span>,
      }),
      columnHelper.accessor((row) => row.driverId?.fullName || "-", {
        id: "driver",
        header: "Original Driver",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="font-semibold text-slate-900">{info.getValue()}</p>
              {row.closureMethod === "COMPLETED_BY_NEXT_DRIVER" && row.completedBy && (
                <p className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700">
                  <ArrowRightLeft className="h-3 w-3" />
                  Closed by: {row.completedBy.fullName}
                </p>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("tripStartTimestamp", {
        header: "Start / End (SL)",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="text-xs">
              <p>In: {formatColomboDateTime(info.getValue())}</p>
              {row.closureTimestamp && (
                <p className="text-slate-500">
                  {row.actualEndTime ? "Out: " : "Closed: "}
                  {formatColomboDateTime(row.closureTimestamp)}
                </p>
              )}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: "fuel",
        header: "Fuel (Start → End)",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="text-xs font-mono">
              {r.startFuelPercentage}% →{" "}
              {r.endFuelPercentage !== undefined ? `${r.endFuelPercentage}%` : "—"}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "odometer",
        header: "Odometer / Dist",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="text-xs font-mono">
              <p>
                {r.startOdometer} → {r.endOdometer ?? "—"}
              </p>
              {r.distanceTravelled !== undefined && (
                <p className="font-bold text-emerald-700">{r.distanceTravelled} km</p>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("tripStatus", {
        header: "Status",
        cell: (info) => {
          const val = info.getValue();
          const method = info.row.original.closureMethod;
          return (
            <div className="flex flex-col gap-1">
              <Badge
                variant={
                  val === "ACTIVE" ? "warning" : val === "COMPLETED" ? "success" : "danger"
                }
              >
                {val}
              </Badge>
              {method === "COMPLETED_BY_NEXT_DRIVER" && (
                <Badge variant="info" className="text-[10px]">
                  Next Driver
                </Badge>
              )}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <Link href={`/admin/trips/${row.original._id}`}>
            <Button variant="outline" size="sm">
              <Eye className="h-3.5 w-3.5" />
              Inspect
            </Button>
          </Link>
        ),
      }),
    ],
    []
  );

  const table = useReactTable({
    data: trips,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <AdminShell
      title="All Vehicle Trips"
      subtitle="Inspect trips, fuel comparisons, odometer logs, and cross-driver completions"
    >
      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            placeholder="Search Trip ID (e.g. TRP-...)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">ACTIVE (Unfinished)</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <select
            value={closureMethod}
            onChange={(e) => setClosureMethod(e.target.value)}
            className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Completion Methods</option>
            <option value="NORMAL">Normal Completion</option>
            <option value="COMPLETED_BY_NEXT_DRIVER">Completed By Next Driver</option>
            <option value="ADMIN_MANUAL">Admin Manual Closure</option>
          </select>
        </CardContent>
      </Card>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-4 py-3">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No trips match your filters.
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.original.closureMethod === "COMPLETED_BY_NEXT_DRIVER"
                          ? "bg-purple-50/40 hover:bg-purple-50/80"
                          : "hover:bg-slate-50"
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </AdminShell>
  );
}

