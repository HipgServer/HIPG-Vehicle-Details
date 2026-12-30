"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, FilePlus2, ScanLine, History, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function MobileBottomNav({ onScanClick }: { onScanClick?: () => void }) {
  const pathname = usePathname();

  const isHome = pathname === "/";
  const isHistory = pathname === "/history";
  const isTrip = pathname.startsWith("/vehicle/");

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-[430px] bg-white/95 backdrop-blur border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(11,31,58,0.06)] pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5 items-center h-16 px-1 relative">
        <Link
          href="/"
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors",
            isHome ? "text-[#1565d8]" : "text-slate-500 hover:text-slate-800"
          )}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>

        {onScanClick ? (
          <button
            type="button"
            onClick={onScanClick}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
              isTrip ? "text-[#1565d8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <FilePlus2 className="h-5 w-5" />
            <span>New Trip</span>
          </button>
        ) : (
          <Link
            href="/"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors",
              isTrip ? "text-[#1565d8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <FilePlus2 className="h-5 w-5" />
            <span>New Trip</span>
          </Link>
        )}

        {/* Center Floating Scan Button */}
        <div className="flex justify-center">
          {onScanClick ? (
            <button
              type="button"
              onClick={onScanClick}
              aria-label="Scan Vehicle QR"
              className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-[#1565d8] text-white shadow-lg shadow-blue-600/35 ring-4 ring-white hover:bg-[#1052b3] active:scale-95 transition-all cursor-pointer"
            >
              <ScanLine className="h-6 w-6" />
            </button>
          ) : (
            <Link
              href="/"
              aria-label="Scan Vehicle QR"
              className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-[#1565d8] text-white shadow-lg shadow-blue-600/35 ring-4 ring-white hover:bg-[#1052b3] active:scale-95 transition-all"
            >
              <ScanLine className="h-6 w-6" />
            </Link>
          )}
        </div>

        <Link
          href="/history"
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors",
            isHistory ? "text-[#1565d8]" : "text-slate-500 hover:text-slate-800"
          )}
        >
          <History className="h-5 w-5" />
          <span>History</span>
        </Link>

        <Link
          href="/admin"
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-500 hover:text-[#1565d8] transition-colors"
        >
          <ShieldCheck className="h-5 w-5" />
          <span>Admin</span>
        </Link>
      </div>
    </nav>
  );
}
