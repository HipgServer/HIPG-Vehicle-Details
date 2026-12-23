"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock } from "lucide-react";

export function SriLankaClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!now) {
    return (
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <span>Loading Sri Lanka time...</span>
      </div>
    );
  }

  const dateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "short",
    day: "2-digit",
    weekday: compact ? undefined : "short",
  }).format(now);

  const timeStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Colombo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(now);

  if (compact) {
    return (
      <div className="flex items-center gap-2 text-xs font-medium text-sky-100">
        <span>{dateStr}</span>
        <span>•</span>
        <span className="font-mono">{timeStr}</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 rounded-2xl border border-sky-200/80 bg-white/95 p-3.5 shadow-sm">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-[#0f294a]">
          <Calendar className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Date (SL)
          </p>
          <p className="text-sm font-bold text-[#0f294a]">{dateStr}</p>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-[#0f294a]">
          <Clock className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Time (UTC+5:30)
          </p>
          <p className="font-mono text-sm font-bold text-[#0f294a]">{timeStr}</p>
        </div>
      </div>
    </div>
  );
}

