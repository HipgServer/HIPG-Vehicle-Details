"use client";

import { useState, useEffect } from "react";
import { ScanLine, Truck, Search } from "lucide-react";
import { QrScannerModal } from "@/components/driver/QrScannerModal";
import { MobileBottomNav } from "@/components/driver/MobileBottomNav";

export default function DriverHomePage() {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const d = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Colombo",
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(now);
      const t = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Colombo",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(now);
      setClock(`${d} • ${t}`);
    };
    update();
    const id = setInterval(update, 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen bg-[#e8effa] flex justify-center">
      <div className="relative flex min-h-screen w-full max-w-[430px] flex-col bg-gradient-to-b from-[#edf4ff] via-[#f8fbff] to-white shadow-xl sm:border-x sm:border-slate-200/80 pb-24">
        <main className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          {/* Live Sri Lanka Date/Time Pill */}
          <div className="mb-6 min-h-[28px] flex items-center justify-center">
            {clock && (
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1 text-xs font-semibold text-[#1565d8] border border-blue-100 shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{clock} (SL)</span>
              </div>
            )}
          </div>

          {/* Brand Logo & Title */}
          <div className="flex flex-col items-center space-y-2">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1565d8] text-white shadow-lg shadow-blue-600/25">
              <Truck className="h-9 w-9 stroke-[2.2]" />
            </div>

            <h1 className="pt-1 text-3xl font-extrabold tracking-tight text-[#0b1f3a]">
              Vehicle Log
            </h1>
            <p className="text-sm font-medium text-slate-600">
              Fleet Management System
            </p>
            <p className="text-xs font-bold tracking-wider uppercase text-[#1565d8]">
              Scan • Record • Complete
            </p>
          </div>

          {/* Hero Truck Image Card (Clean, No Overlap) */}
          <div className="mt-7 w-full overflow-hidden rounded-3xl bg-white p-1.5 shadow-md shadow-blue-900/8 border border-blue-100/80">
            <img
              src="/images/truck-hero.jpg"
              alt="Commercial Fleet Truck"
              className="h-52 w-full rounded-[20px] object-cover"
            />
          </div>

          {/* Action Buttons — Cleanly Aligned & Full Width */}
          <div className="mt-6 w-full space-y-3">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[#1565d8] text-base font-bold text-white shadow-lg shadow-blue-600/25 hover:bg-[#1052b3] active:scale-[0.98] transition-all cursor-pointer"
            >
              <ScanLine className="h-5 w-5" />
              Scan Vehicle QR
            </button>

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[#1565d8] border border-blue-200 hover:bg-blue-50/70 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Search className="h-4 w-4" />
              Manual Vehicle Search
            </button>
          </div>

          {/* Balanced Helper Text */}
          <p className="mt-4 max-w-[280px] text-xs leading-relaxed text-slate-500 text-balance">
            Get started by scanning your vehicle QR code
          </p>
        </main>

        <MobileBottomNav onScanClick={() => setScannerOpen(true)} />
      </div>

      <QrScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </div>
  );
}
