import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

interface ParsedOdometer {
  value: number | null;
  candidates: number[];
  confidence: number;
  rawText: string;
}

async function readWithGemini(
  file: File,
  apiKey: string,
  minExpected?: number
): Promise<ParsedOdometer | null> {
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const buffer = Buffer.from(await file.arrayBuffer());
  const base64Data = buffer.toString("base64");
  const mimeType = file.type || "image/jpeg";

  const minHint =
    minExpected !== undefined && Number.isFinite(minExpected)
      ? ` The reading should normally be greater than or equal to ${minExpected}.`
      : "";

  const prompt = `Read the vehicle's TOTAL ODOMETER mileage reading (labeled ODO or the main cumulative km counter) from this dashboard photo.
Ignore trip meters (TRIP A / TRIP B), speedometer numbers, RPM, fuel percentages, clock time, and warning icons.${minHint}
Return ONLY a valid JSON object in this exact format with no markdown or extra text:
{"odometer": 125430, "candidates": [125430], "confidence": 95}
If the odometer reading cannot be read clearly, return:
{"odometer": null, "candidates": [], "confidence": 0}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      console.warn(`Gemini OCR returned HTTP ${res.status}`);
      return null;
    }

    const json = await res.json();
    const rawText: string =
      json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    if (!rawText) return null;

    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);

    const value =
      typeof parsed?.odometer === "number" && Number.isFinite(parsed.odometer)
        ? Math.round(parsed.odometer)
        : null;

    const candidates: number[] = Array.isArray(parsed?.candidates)
      ? parsed.candidates
          .map((n: unknown) => Math.round(Number(n)))
          .filter((n: number) => Number.isFinite(n) && n >= 0)
      : value !== null
      ? [value]
      : [];

    if (value !== null && !candidates.includes(value)) {
      candidates.unshift(value);
    }

    const confidence =
      typeof parsed?.confidence === "number"
        ? Math.min(100, Math.max(0, Math.round(parsed.confidence)))
        : value !== null
        ? 90
        : 0;

    return {
      value,
      candidates: candidates.slice(0, 5),
      confidence,
      rawText,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn("Gemini OCR error:", err);
    return null;
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`ocr-odometer:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many OCR requests" }, { status: 429 });
  }

  const incomingForm = await req.formData();
  const file = incomingForm.get("file") as File | null;
  const minExpectedRaw = incomingForm.get("minExpected");
  const minExpected =
    minExpectedRaw !== null && String(minExpectedRaw).trim() !== ""
      ? Number(minExpectedRaw)
      : undefined;

  if (!file || file.size === 0) {
    return NextResponse.json({ error: "No image file provided." }, { status: 400 });
  }

  // 1. Primary: Google Gemini Vision AI (runs directly on Vercel, free daily tier)
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiApiKey) {
    const geminiResult = await readWithGemini(file, geminiApiKey, minExpected);
    if (geminiResult) {
      return NextResponse.json({
        fallback: false,
        engine: "Gemini AI",
        ...geminiResult,
      });
    }
  }

  // 2. Secondary: Self-hosted PaddleOCR microservice (if OCR_SERVICE_URL is configured)
  const serviceUrl = process.env.OCR_SERVICE_URL?.trim().replace(/\/+$/, "");
  if (serviceUrl) {
    try {
      const forwardForm = new FormData();
      forwardForm.append("file", file, file.name || "meter.jpg");
      if (minExpected !== undefined && Number.isFinite(minExpected)) {
        forwardForm.append("min_expected", String(minExpected));
      }

      const headers: Record<string, string> = {};
      if (process.env.OCR_SERVICE_API_KEY) {
        headers["x-ocr-api-key"] = process.env.OCR_SERVICE_API_KEY;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15_000);

      const res = await fetch(`${serviceUrl}/ocr/odometer`, {
        method: "POST",
        headers,
        body: forwardForm,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        return NextResponse.json({
          fallback: false,
          engine: "PaddleOCR",
          value: data.value ?? null,
          candidates: Array.isArray(data.candidates) ? data.candidates : [],
          confidence: data.confidence ?? 0,
          rawText: data.rawText ?? "",
        });
      }
    } catch (err) {
      console.warn("PaddleOCR service unreachable, falling back to Tesseract:", err);
    }
  }

  // 3. Final fallback: In-browser Tesseract.js OCR (100% free, zero config)
  return NextResponse.json({
    fallback: true,
    reason: "Using in-browser Tesseract.js OCR fallback",
  });
}
