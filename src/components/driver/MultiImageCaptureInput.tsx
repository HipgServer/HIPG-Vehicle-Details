"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface MultiImageCaptureInputProps {
  label: string;
  helperText?: string;
  files: File[];
  onChange: (files: File[]) => void;
  maxFiles?: number;
  maxSizeMb?: number;
}

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export function MultiImageCaptureInput({
  label,
  helperText,
  files,
  onChange,
  maxFiles = 3,
  maxSizeMb = 10,
}: MultiImageCaptureInputProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>([]);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;

    const nextFiles = [...files];
    const nextPreviews = [...previews];

    for (const f of Array.from(incoming)) {
      if (nextFiles.length >= maxFiles) {
        toast.warning(`Maximum ${maxFiles} photos allowed.`);
        break;
      }
      if (!ALLOWED_TYPES.includes(f.type.toLowerCase())) {
        toast.error(`${f.name}: Only JPG, PNG, WEBP allowed.`);
        continue;
      }
      if (f.size > maxSizeMb * 1024 * 1024) {
        toast.error(`${f.name}: File exceeds ${maxSizeMb} MB.`);
        continue;
      }
      nextFiles.push(f);
      nextPreviews.push(URL.createObjectURL(f));
    }

    setPreviews(nextPreviews);
    onChange(nextFiles);

    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  };

  const removeAt = (idx: number) => {
    const url = previews[idx];
    if (url) URL.revokeObjectURL(url);
    setPreviews(previews.filter((_, i) => i !== idx));
    onChange(files.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-bold text-[#0b1f3a] leading-snug">{label}</span>
        <span className="shrink-0 text-[11px] font-semibold text-slate-400">
          {files.length}/{maxFiles} photos (Optional)
        </span>
      </div>
      {helperText && <p className="text-[11px] text-slate-500">{helperText}</p>}

      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => addFiles(e.target.files)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => addFiles(e.target.files)}
      />

      {previews.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {previews.map((url, idx) => (
            <div
              key={url}
              className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
            >
              <img
                src={url}
                alt={`Condition photo ${idx + 1}`}
                className="h-20 w-full object-cover"
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => removeAt(idx)}
                className="absolute top-1 right-1 rounded-full bg-red-600/90 p-1 text-white shadow hover:bg-red-700 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {files.length < maxFiles && (
        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-300 bg-[#f0f6ff] px-3 py-2 text-xs font-bold text-[#1565d8] hover:bg-blue-100 cursor-pointer"
          >
            <Camera className="h-4 w-4 shrink-0" />
            <span>Add Photo</span>
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ImagePlus className="h-4 w-4 shrink-0" />
            <span>From Gallery</span>
          </button>
        </div>
      )}
    </div>
  );
}

