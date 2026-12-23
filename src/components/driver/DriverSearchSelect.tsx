"use client";

import { useEffect, useState, useMemo } from "react";
import { Search, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DriverOption {
  _id: string;
  fullName: string;
  employeeId: string;
  department: string;
}

interface DriverSearchSelectProps {
  value: string;
  onSelect: (driver: DriverOption | null) => void;
  label?: string;
  placeholder?: string;
  excludeDriverId?: string;
  /** When true, always displays the full scrollable driver card list matching the Select Driver screen */
  inlineList?: boolean;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

const AVATAR_COLORS = [
  "bg-blue-600 text-white",
  "bg-sky-600 text-white",
  "bg-indigo-600 text-white",
  "bg-emerald-600 text-white",
  "bg-slate-700 text-white",
];

export function DriverSearchSelect({
  value,
  onSelect,
  label = "Select Driver",
  placeholder = "Search driver...",
  excludeDriverId,
  inlineList = false,
}: DriverSearchSelectProps) {
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(inlineList);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/drivers/active")
      .then((r) => r.json())
      .then((data) => {
        if (active && Array.isArray(data.drivers)) {
          setDrivers(data.drivers);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selected = useMemo(
    () => drivers.find((d) => d._id === value) || null,
    [drivers, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return drivers.filter((d) => {
      if (excludeDriverId && d._id === excludeDriverId) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.employeeId.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q)
      );
    });
  }, [drivers, query, excludeDriverId]);

  const showList = inlineList || open || !selected;

  return (
    <div className="space-y-3">
      {label && !inlineList && (
        <label className="block text-sm font-bold text-[#0b1f3a]">
          {label} <span className="text-red-500">*</span>
        </label>
      )}

      {/* Search Input */}
      {showList && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={loading ? "Loading drivers..." : placeholder}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-[#1565d8] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Selected Compact Pill (non-inline mode) */}
      {selected && !showList && (
        <div className="flex items-center justify-between rounded-2xl border border-[#1565d8] bg-[#e8f1ff]/70 p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1565d8] text-xs font-bold text-white">
              {getInitials(selected.fullName)}
            </div>
            <div>
              <p className="text-sm font-bold text-[#0b1f3a]">{selected.fullName}</p>
              <p className="text-xs font-medium text-slate-600">
                {selected.employeeId} • {selected.department}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#1565d8] border border-blue-200 hover:bg-blue-50 cursor-pointer"
          >
            Change
          </button>
        </div>
      )}

      {/* Scrollable Driver Card List */}
      {showList && (
        <div
          className={cn(
            "space-y-2",
            !inlineList && "max-h-60 overflow-y-auto pr-0.5"
          )}
        >
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              {loading ? "Loading active drivers..." : "No matching drivers found."}
            </div>
          ) : (
            filtered.map((d, idx) => {
              const isSelected = value === d._id;
              return (
                <button
                  key={d._id}
                  type="button"
                  onClick={() => {
                    onSelect(d);
                    setQuery("");
                    if (!inlineList) setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition-all cursor-pointer shadow-xs",
                    isSelected
                      ? "border-[#1565d8] bg-[#e8f1ff]/90 ring-1 ring-[#1565d8]/30"
                      : "border-slate-200/80 bg-white hover:border-blue-300 hover:bg-blue-50/40"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold shadow-xs",
                        AVATAR_COLORS[idx % AVATAR_COLORS.length]
                      )}
                    >
                      {getInitials(d.fullName)}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0b1f3a]">{d.fullName}</p>
                      <p className="text-xs font-medium text-slate-500">
                        {d.employeeId}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-[#1565d8] fill-[#1565d8] stroke-white" />
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
