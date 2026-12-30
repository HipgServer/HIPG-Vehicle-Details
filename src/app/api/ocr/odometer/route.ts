import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`ocr-odometer:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many OCR requests" }, { status: 429 });
  }

  const serviceUrl = process.env.OCR_SERVICE_URL?.trim().replace(/\/+$/, "");
  if (!serviceUrl) {
    // Signal client to fall back seamlessly to in-browser Tesseract.js OCR
    return NextResponse.json({
      fallback: true,
      reason: "OCR_SERVICE_URL not configured",
    });
  }

  try {
    const incomingForm = await req.formData();
    const file = incomingForm.get("file") as File | null;
    const minExpected = incomingForm.get("minExpected");

    if (!file || file.size === 0) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const forwardForm = new FormData();
    forwardForm.append("file", file, file.name || "meter.jpg");
    if (minExpected !== null && String(minExpected).trim() !== "") {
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

    if (!res.ok) {
      console.warn(`PaddleOCR service returned ${res.status}, falling back to Tesseract.`);
      return NextResponse.json({
        fallback: true,
        reason: `OCR service error (${res.status})`,
      });
    }

    const data = await res.json();
    return NextResponse.json({
      fallback: false,
      engine: data.engine || "paddleocr",
      value: data.value ?? null,
      candidates: Array.isArray(data.candidates) ? data.candidates : [],
      confidence: data.confidence ?? 0,
      rawText: data.rawText ?? "",
    });
  } catch (err) {
    console.warn("PaddleOCR service unreachable, falling back to Tesseract:", err);
    return NextResponse.json({
      fallback: true,
      reason: "OCR service unreachable",
    });
  }
}

