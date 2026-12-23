"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Loader2, ArrowRightLeft } from "lucide-react";
import { MobileBottomNav } from "@/components/driver/MobileBottomNav";
import { cn } from "@/lib/utils";

interface RecentTrip {
  _id: string;
  tripId: string;
  tripStatus: string;
  distanceTravelled: number | null;
  closureMethod: string | null;
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  date: string;
  startTime: string;
  endTime: string | null;
}

const TABS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
] as const;

export default function TripHistoryPage() {
  const [range, setRange] = useState<"today" | "week" | "month">("today");
  const [trips, setTrips] = useState<RecentTrip[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/trips/recent?range=${range}`)
      .then((r) => r.json())
      .then((d) => setTrips(d.trips || []))
      .catch(() => setTrips([]))
      .finally(() => setLoading(false));
  }, [range]);

  return (
    <div className="min-h-screen bg-[#f4f7fc] pb-24">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-100">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3.5">
          <Link
            href="/"
            className="rounded-full p-1.5 text-[#0b1f3a] hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-lg font-extrabold text-[#0b1f3a]">Trip History</h1>
        </div>

        {/* Segmented Tabs matching reference mockup */}
        <div className="mx-auto max-w-md px-4 pb-3">
          <div className="grid grid-cols-3 gap-1.5 rounded-full bg-slate-100 p-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setRange(t.key)}
                className={cn(
                  "rounded-full py-2 text-xs font-bold transition-all cursor-pointer",
                  range === t.key
                    ? "bg-[#1565d8] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0b1f3a]"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-3 p-4">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-[#1565d8]" />
          </div>
        ) : trips.length === 0 ? (
          <div className="rounded-3xl bg-white p-10 text-center border border-slate-200/80 shadow-xs">
            <p className="text-sm font-bold text-[#0b1f3a]">No trips found</p>
            <p className="mt-1 text-xs text-slate-500">
              Trips recorded in this period will appear here.
            </p>
          </div>
        ) : (
          trips.map((trip) => (
            <div
              key={trip._id}
              className="flex items-center justify-between rounded-2xl bg-white p-3.5 border border-slate-200/70 shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/images/truck-hero.jpg"
                  alt={trip.vehicleNumber}
                  className="h-12 w-12 shrink-0 rounded-full object-cover border border-blue-100"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                        trip.tripStatus === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      )}
                    >
                      {trip.tripStatus === "COMPLETED" ? "Completed" : "Active"}
                    </span>
                    {trip.closureMethod === "COMPLETED_BY_NEXT_DRIVER" && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                        <ArrowRightLeft className="h-2.5 w-2.5" />
                        Handover
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm font-extrabold text-[#0b1f3a]">
                    {trip.vehicleNumber}
                    {trip.distanceTravelled !== null && (
                      <span className="font-semibold text-slate-500">
                        {" "}
                        • {trip.distanceTravelled} km
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">
                    {trip.startTime}
                    {trip.endTime ? ` – ${trip.endTime}` : " (In progress)"} •{" "}
                    {trip.driverName}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </div>
          ))
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
}

