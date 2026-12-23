"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { toast } from "sonner";

interface ImageCaptureInputProps {
  label: string;
  required?: boolean;
  file: File | null;
  onChange: (file: File | null) => void;
  maxSizeMb?: number;
  helperText?: string;
  compact?: boolean;
}

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export function ImageCaptureInput({
  label,
  required = false,
  file,
  onChange,
  maxSizeMb = 10,
  helperText = "Take a photo of the fuel gauge",
  compact = false,
}: ImageCaptureInputProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (selected: File | null) => {
    setError(null);
    if (!selected) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      onChange(null);
      return;
    }

    if (!ALLOWED_TYPES.includes(selected.type.toLowerCase())) {
      const msg = "Only JPG, JPEG, PNG, and WEBP images are allowed.";
      setError(msg);
      toast.error(msg);
      return;
    }

    if (selected.size > maxSizeMb * 1024 * 1024) {
      const msg = `File too large (${formatBytes(selected.size)}). Max ${maxSizeMb} MB.`;
      setError(msg);
      toast.error(msg);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(selected));
    onChange(selected);
  };

  return (
    <div className="space-y-2">
      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] || null)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] || null)}
      />

      {file && previewUrl ? (
        <div className="overflow-hidden rounded-2xl border border-emerald-400 bg-emerald-50/40 p-2">
          <div className="flex items-center gap-3">
            <img
              src={previewUrl}
              alt={label}
              className="h-20 w-24 shrink-0 rounded-xl object-cover bg-slate-900"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{file.name}</span>
              </div>
              <p className="text-[11px] text-slate-500">{formatBytes(file.size)}</p>
              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#1565d8] border border-blue-200 cursor-pointer"
                >
                  Retake
                </button>
                <button
                  type="button"
                  onClick={() => handleFile(null)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 border border-red-200 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : compact ? (
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[#0b1f3a]">
            {label} {required && <span className="text-red-500">*</span>}
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="flex h-16 items-center justify-center gap-2 rounded-xl border border-dashed border-[#1565d8]/50 bg-[#e8f1ff]/60 text-xs font-bold text-[#1565d8] hover:bg-blue-100 cursor-pointer"
            >
              <Camera className="h-5 w-5" />
              Camera
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="flex h-16 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ImagePlus className="h-5 w-5" />
              Gallery
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-blue-300 bg-[#f0f6ff] p-3.5 text-center space-y-2.5">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex w-full flex-col items-center gap-1 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#1565d8]">
              <Camera className="h-5 w-5" />
              <span>
                {label} {required && <span className="text-red-500">*</span>}
              </span>
            </div>
            <p className="text-xs text-slate-500">{helperText}</p>
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5 text-[#1565d8]" />
            Or choose from gallery
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
