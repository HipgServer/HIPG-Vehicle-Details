"use client";

import { cn } from "@/lib/utils";

export type FuelLevelOption = "Empty" | "1/4" | "1/2" | "3/4" | "Full";

const LEVELS: Array<{ label: FuelLevelOption; pct: number }> = [
  { label: "Empty", pct: 0 },
  { label: "1/4", pct: 25 },
  { label: "1/2", pct: 50 },
  { label: "3/4", pct: 75 },
  { label: "Full", pct: 100 },
];

interface FuelGaugeInputProps {
  level: FuelLevelOption;
  percentage: number;
  onLevelChange: (lvl: FuelLevelOption) => void;
  onPercentageChange: (pct: number) => void;
  title?: string;
}

export function FuelGaugeInput({
  level,
  percentage,
  onLevelChange,
  onPercentageChange,
  title = "Starting Fuel Level",
}: FuelGaugeInputProps) {
  // Semi-circle arc geometry (radius = 80, center = 100,95)
  const radius = 78;
  const circumference = Math.PI * radius; // half circle length
  const dashOffset = circumference - (percentage / 100) * circumference;

  const strokeColor =
    percentage <= 20
      ? "#ef4444"
      : percentage <= 45
      ? "#f59e0b"
      : "#16a34a";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-[#0b1f3a]">
          {title} <span className="text-red-500">*</span>
        </span>
      </div>

      {/* 5 Pill Buttons matching reference mockup */}
      <div className="grid grid-cols-5 gap-1.5">
        {LEVELS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              onLevelChange(item.label);
              onPercentageChange(item.pct);
            }}
            className={cn(
              "min-h-[38px] rounded-lg px-1 py-2 text-[11px] sm:text-xs font-bold transition-all border cursor-pointer",
              level === item.label
                ? "bg-[#1565d8] text-white border-[#1565d8] shadow-sm shadow-blue-600/20"
                : "bg-white text-slate-700 border-slate-200 hover:bg-blue-50"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Semi-Circular SVG Fuel Gauge */}
      <div className="flex flex-col items-center pt-1">
        <div className="relative w-full max-w-[224px] h-28 flex items-end justify-center">
          <svg viewBox="0 0 200 110" className="w-full h-full overflow-visible">
            {/* Background track arc */}
            <path
              d="M 22 95 A 78 78 0 0 1 178 95"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Active value arc */}
            <path
              d="M 22 95 A 78 78 0 0 1 178 95"
              fill="none"
              stroke={strokeColor}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: "stroke-dashoffset 220ms ease, stroke 220ms ease" }}
            />
          </svg>
          <div className="absolute bottom-2 text-center">
            <span className="text-3xl font-extrabold tracking-tight text-[#0b1f3a]">
              {percentage}%
            </span>
          </div>
        </div>

        {/* Fine-tune slider */}
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={percentage}
          aria-label="Fuel percentage slider"
          onChange={(e) => {
            const val = Number(e.target.value);
            onPercentageChange(val);
            if (val <= 10) onLevelChange("Empty");
            else if (val <= 37) onLevelChange("1/4");
            else if (val <= 62) onLevelChange("1/2");
            else if (val <= 87) onLevelChange("3/4");
            else onLevelChange("Full");
          }}
          className="mt-1 h-2 w-full max-w-[240px] cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#1565d8]"
        />
      </div>
    </div>
  );
}
