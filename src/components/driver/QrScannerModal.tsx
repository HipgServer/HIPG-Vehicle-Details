"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search, AlertTriangle, Loader2, Zap } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
}

export function QrScannerModal({ open, onClose }: QrScannerModalProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState("");
  const [manualResults, setManualResults] = useState<
    Array<{
      _id: string;
      vehicleNumber: string;
      vehicleType: string;
      brand: string;
      model: string;
      status: string;
    }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [validating, setValidating] = useState(false);
  const scanLockedRef = useRef(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!open || mode !== "camera") return;

    scanLockedRef.current = false;
    setCameraError(null);
    const regionId = "qr-reader-region";
    let isMounted = true;

    const startScanner = async () => {
      try {
        const scanner = new Html5Qrcode(regionId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (scanLockedRef.current || !isMounted) return;
            scanLockedRef.current = true;
            setValidating(true);

            try {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 12000);
              const res = await fetch(
                `/api/vehicles/lookup?token=${encodeURIComponent(decodedText)}`,
                { signal: controller.signal, cache: "no-store" }
              );
              clearTimeout(timeoutId);
              const data = await res.json();
              if (!res.ok) {
                toast.error(data.error || "Invalid vehicle QR code.");
                setTimeout(() => {
                  scanLockedRef.current = false;
                  setValidating(false);
                }, 2000);
                return;
              }

              let token = decodedText.trim();
              if (token.includes("/vehicle/")) {
                token = token.split("/vehicle/")[1].split(/[?#]/)[0].replace(/\/+$/, "");
              }
              await scanner.stop().catch(() => {});
              onClose();
              router.push(`/vehicle/${encodeURIComponent(token)}`);
            } catch (err) {
              const isTimeout = err instanceof Error && err.name === "AbortError";
              toast.error(
                isTimeout
                  ? "Server took too long to respond. Please check internet connection."
                  : "Network error validating QR code."
              );
              setTimeout(() => {
                scanLockedRef.current = false;
                setValidating(false);
              }, 1500);
            }
          },
          () => {}
        );
      } catch (err) {
        if (isMounted) {
          setCameraError(
            err instanceof Error
              ? err.message
              : "Camera permission denied or unavailable."
          );
        }
      }
    };

    const timer = setTimeout(startScanner, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, mode, onClose, router]);

  useEffect(() => {
    if (!open || mode !== "manual") return;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/vehicles/search?q=${encodeURIComponent(manualQuery.trim())}`
        );
        const data = await res.json();
        setManualResults(data.vehicles || []);
      } catch {
        setManualResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [manualQuery, open, mode]);

  if (!open) return null;

  const handleManualSelect = (vehicleNumber: string) => {
    onClose();
    router.push(`/vehicle/manual-${encodeURIComponent(vehicleNumber)}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b1f3a] text-white">
      {/* Top Header matching mockup */}
      <div className="flex items-center justify-between px-4 py-4">
        <button
          type="button"
          onClick={() => (mode === "manual" ? setMode("camera") : onClose())}
          className="rounded-full p-2 text-white hover:bg-white/10 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="text-base font-bold tracking-tight">
          {mode === "camera" ? "Scan Vehicle" : "Manual Search"}
        </h2>
        <div className="rounded-full p-2 text-sky-200/80">
          <Zap className="h-5 w-5" />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col justify-center overflow-y-auto px-6 pb-8">
        {mode === "camera" ? (
          <div className="mx-auto w-full max-w-xs flex flex-col items-center space-y-6">
            {/* Corner-Bracketed QR Frame */}
            <div className="relative w-full aspect-square max-w-[280px] rounded-3xl overflow-hidden bg-slate-950/60 flex items-center justify-center">
              <div id="qr-reader-region" className="w-full h-full" />

              {/* Decorative white corner brackets matching mockup */}
              <div className="pointer-events-none absolute top-3 left-3 h-10 w-10 border-t-4 border-l-4 border-white rounded-tl-2xl" />
              <div className="pointer-events-none absolute top-3 right-3 h-10 w-10 border-t-4 border-r-4 border-white rounded-tr-2xl" />
              <div className="pointer-events-none absolute bottom-3 left-3 h-10 w-10 border-b-4 border-l-4 border-white rounded-bl-2xl" />
              <div className="pointer-events-none absolute bottom-3 right-3 h-10 w-10 border-b-4 border-r-4 border-white rounded-br-2xl" />

              {validating && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b1f3a]/85 gap-2">
                  <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
                  <p className="text-sm font-semibold">Identifying vehicle...</p>
                </div>
              )}
            </div>

            <p className="text-center text-sm font-medium text-sky-100/90 max-w-[220px]">
              Point your camera at the vehicle QR code
            </p>

            {cameraError && (
              <div className="w-full rounded-2xl border border-amber-400/40 bg-amber-950/50 p-3.5 text-xs text-amber-100 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* White Pill Manual Search Button */}
            <button
              type="button"
              onClick={() => setMode("manual")}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-[#0b1f3a] shadow-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Search className="h-4 w-4 text-[#1565d8]" />
              Manual Search
            </button>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-sm space-y-4 self-start pt-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <Input
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Search vehicle (e.g. WP ABC-1234)"
                className="pl-10 bg-white text-[#0b1f3a] border-0 rounded-full"
              />
            </div>

            <div className="space-y-2.5">
              {searching ? (
                <div className="py-10 text-center text-sm text-sky-200">Searching...</div>
              ) : manualResults.length === 0 ? (
                <div className="py-10 text-center text-sm text-sky-200/80">
                  No matching vehicles found.
                </div>
              ) : (
                manualResults.map((v) => (
                  <button
                    key={v._id}
                    type="button"
                    onClick={() => handleManualSelect(v.vehicleNumber)}
                    className="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left text-[#0b1f3a] shadow-md hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-base font-extrabold">{v.vehicleNumber}</p>
                      <p className="text-xs text-slate-500">
                        {v.vehicleType} • {v.brand} {v.model}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        v.status === "AVAILABLE"
                          ? "bg-emerald-100 text-emerald-700"
                          : v.status === "IN_USE"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {v.status}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
