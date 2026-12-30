"use client";

export interface OdometerOcrResult {
  value: number | null;
  candidates: number[];
  confidence: number;
  rawText: string;
}

/**
 * Upscales/resizes the photo and applies grayscale + contrast stretch
 * so Tesseract can read LCD, LED, and analog odometer digits more reliably.
 */
async function preprocessImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const maxWidth = 1280;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error("Canvas not supported"));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        // Convert to grayscale with contrast boost
        const contrast = 1.45;
        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          let enhanced = (gray - 128) * contrast + 128;
          enhanced = Math.max(0, Math.min(255, enhanced));
          data[i] = enhanced;
          data[i + 1] = enhanced;
          data[i + 2] = enhanced;
        }

        ctx.putImageData(imageData, 0, 0);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image for OCR"));
    };

    img.src = url;
  });
}

function extractCandidates(rawText: string, minExpected?: number): number[] {
  const matches = rawText.match(/\d{3,7}/g) || [];
  const unique = Array.from(
    new Set(
      matches
        .map((m) => Number(m))
        .filter((n) => Number.isFinite(n) && n >= 100 && n <= 9_999_999)
    )
  );

  // Sort: prefer numbers >= minExpected first, then longest/largest readings
  return unique.sort((a, b) => {
    if (minExpected !== undefined) {
      const aValid = a >= minExpected ? 1 : 0;
      const bValid = b >= minExpected ? 1 : 0;
      if (aValid !== bValid) return bValid - aValid;
    }
    return b - a;
  });
}

export async function readOdometerFromImage(
  file: File,
  options?: {
    minExpected?: number;
    onProgress?: (progress: number) => void;
  }
): Promise<OdometerOcrResult> {
  const processedDataUrl = await preprocessImage(file);
  const { createWorker } = await import("tesseract.js");

  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        options?.onProgress?.(Math.round(m.progress * 100));
      }
    },
  });

  try {
    await worker.setParameters({
      tessedit_char_whitelist: "0123456789 ",
    });

    const { data } = await worker.recognize(processedDataUrl);
    const rawText = (data.text || "").trim();
    const candidates = extractCandidates(rawText, options?.minExpected);

    return {
      value: candidates.length > 0 ? candidates[0] : null,
      candidates: candidates.slice(0, 5),
      confidence: Math.round(data.confidence || 0),
      rawText,
    };
  } finally {
    await worker.terminate();
  }
}

