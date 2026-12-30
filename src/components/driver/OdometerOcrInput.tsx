"use client";

import { useRef, useState } from "react";
import {
  Camera,
  ImagePlus,
  Loader2,
  ScanText,
  CheckCircle2,
  AlertCircle,
  Gauge,
} from "lucide-react";
import { toast } from "sonner";
import { Input, Label } from "@/components/ui/input";
import { readOdometerFromImage } from "@/lib/odometer-ocr";
import { cn } from "@/lib/utils";

interface OdometerOcrInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  photoFile: File | null;
  onPhotoChange: (file: File | null) => void;
  /** When completing a trip, pass startOdometer to compute distance & prioritize valid readings */
  startOdometer?: number;
  requiredPhoto?: boolean;
  placeholder?: string;
}

export function OdometerOcrInput({
  id,
  label,
  value,
  onChange,
  photoFile,
  onPhotoChange,
  startOdometer,
  requiredPhoto = false,
  placeholder = "e.g. 125430",
}: OdometerOcrInputProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [scanLabel, setScanLabel] = useState("Reading digits...");
  const [progress, setProgress] = useState(0);
  const [candidates, setCandidates] = useState<number[]>([]);
  const [status, setStatus] = useState<"idle" | "success" | "not_found">("idle");
  const [engineUsed, setEngineUsed] = useState<string>("Auto OCR");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const runOcr = async (file: File) => {
    setScanning(true);
    setProgress(25);
    setScanLabel("Scanning meter photo...");
    setStatus("idle");
    setCandidates([]);
    setConfidence(null);

    try {
      // 1. Try server-side OCR first (Gemini AI → PaddleOCR) via /api/ocr/odometer
      const fd = new FormData();
      fd.append("file", file);
      if (startOdometer !== undefined) {
        fd.append("minExpected", String(startOdometer));
      }

      const apiRes = await fetch("/api/ocr/odometer", {
        method: "POST",
        body: fd,
      });

      if (apiRes.ok) {
        const json = await apiRes.json();
        if (!json.fallback) {
          const detectedEngine = json.engine || "Gemini AI";
          setProgress(100);
          setEngineUsed(detectedEngine);
          setConfidence(json.confidence ?? null);
          setCandidates(Array.isArray(json.candidates) ? json.candidates : []);

          if (json.value !== null && json.value !== undefined) {
            onChange(String(json.value));
            setStatus("success");
            toast.success(
              `${detectedEngine} detected: ${Number(json.value).toLocaleString()} km. Please verify.`
            );
          } else {
            setStatus("not_found");
            toast.warning("Could not read digits clearly. Please enter manually.");
          }
          return;
        }
      }

      // 2. Seamless automatic fallback to free in-browser Tesseract.js OCR
      setEngineUsed("Tesseract OCR");
      setScanLabel("Reading digits locally...");
      setProgress(0);

      const result = await readOdometerFromImage(file, {
        minExpected: startOdometer,
        onProgress: (p) => setProgress(p),
      });

      setConfidence(result.confidence);
      setCandidates(result.candidates);

      if (result.value !== null) {
        onChange(String(result.value));
        setStatus("success");
        toast.success(`Odometer detected: ${result.value.toLocaleString()} km. Please verify.`);
      } else {
        setStatus("not_found");
        toast.warning("Could not read digits clearly. Please enter the reading manually.");
      }
    } catch {
      setStatus("not_found");
      toast.error("OCR scan failed. Please enter the odometer reading manually.");
    } finally {
      setScanning(false);
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    onPhotoChange(file);
    await runOcr(file);
  };

  const numericValue = value ? Number(value) : null;
  const distance =
    startOdometer !== undefined &&
    numericValue !== null &&
    !Number.isNaN(numericValue) &&
    numericValue >= startOdometer
      ? numericValue - startOdometer
      : null;

  const isInvalidLower =
    startOdometer !== undefined &&
    numericValue !== null &&
    !Number.isNaN(numericValue) &&
    numericValue < startOdometer;

  return (
    <div className="space-y-2.5 rounded-2xl border border-blue-100 bg-[#f6f9ff] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="flex items-center gap-1.5 text-[#0b1f3a]">
          <Gauge className="h-4 w-4 text-[#1565d8]" />
          {label} <span className="text-red-500">*</span>
          {requiredPhoto && <span className="text-[10px] text-slate-500">(Photo req.)</span>}
        </Label>
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#1565d8]">
          <ScanText className="h-3 w-3" />
          {engineUsed}
        </span>
      </div>

      {/* Hidden camera & gallery inputs */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
      />

      {/* Capture Meter Photo Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={scanning}
          onClick={() => cameraRef.current?.click()}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1565d8] text-xs font-bold text-white shadow-xs hover:bg-[#1052b3] disabled:opacity-60 cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5" />
          Scan Meter Photo
        </button>
        <button
          type="button"
          disabled={scanning}
          onClick={() => galleryRef.current?.click()}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-xs font-bold text-[#1565d8] border border-blue-200 hover:bg-blue-50 disabled:opacity-60 cursor-pointer"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          Upload Photo
        </button>
      </div>

      {/* Preview & OCR Progress */}
      {(previewUrl || scanning) && (
        <div className="flex items-center gap-3 rounded-xl bg-white p-2.5 border border-slate-200">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Meter preview"
              className="h-14 w-20 shrink-0 rounded-lg object-cover bg-slate-900"
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            {scanning ? (
              <>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#1565d8]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {scanLabel} {progress > 0 ? `${progress}%` : ""}
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-[#1565d8] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </>
            ) : status === "success" ? (
              <p className="flex items-center gap-1 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {engineUsed} detected{confidence !== null ? ` (${confidence}%)` : ""} — verify below
              </p>
            ) : status === "not_found" ? (
              <p className="flex items-center gap-1 text-xs font-semibold text-amber-700">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Digits unclear — type manually or retake
              </p>
            ) : photoFile ? (
              <p className="truncate text-xs text-slate-600">{photoFile.name}</p>
            ) : null}
          </div>
        </div>
      )}

      {/* Candidate Pills when multiple numbers detected */}
      {candidates.length > 1 && (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-500">
            Tap the correct meter reading:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {candidates.map((cand) => (
              <button
                key={cand}
                type="button"
                onClick={() => onChange(String(cand))}
                className={cn(
                  "rounded-full px-3 py-1 font-mono text-xs font-bold border cursor-pointer transition-colors",
                  value === String(cand)
                    ? "bg-[#1565d8] text-white border-[#1565d8]"
                    : "bg-white text-[#0b1f3a] border-slate-300 hover:bg-blue-50"
                )}
              >
                {cand.toLocaleString()} km
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Numeric Odometer Value Input (Auto-filled by OCR, editable by driver) */}
      <Input
        id={id}
        type="number"
        min={startOdometer ?? 0}
        inputMode="numeric"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "bg-white font-mono text-base font-bold",
          isInvalidLower && "border-red-500 focus:border-red-500"
        )}
      />

      {/* Live Distance Calculation Card */}
      {isInvalidLower && (
        <p className="flex items-center gap-1 text-xs font-bold text-red-600">
          <AlertCircle className="h-3.5 w-3.5" />
          End reading must be at least {startOdometer?.toLocaleString()} km
        </p>
      )}
      {distance !== null && (
        <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
          <span className="font-semibold text-emerald-800">
            {startOdometer?.toLocaleString()} → {numericValue?.toLocaleString()} km
          </span>
          <span className="font-extrabold text-emerald-700">
            Distance: {distance.toLocaleString()} km
          </span>
        </div>
      )}
    </div>
  );
}
