import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

interface ParsedOdometer {
  value: number | null;
  candidates: number[];
  confidence: number;
  rawText: string;
  modelUsed?: string;
}

type GeminiAttemptResult =
  | { ok: true; data: ParsedOdometer }
  | { ok: false; error: string; status: number };

async function readWithGemini(
  file: File,
  apiKey: string,
  minExpected?: number
): Promise<GeminiAttemptResult> {
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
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
  const timeoutId = setTimeout(() => controller.abort(), 25_000);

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
      const errBody = await res.text().catch(() => "");
      console.error(`Gemini OCR HTTP ${res.status} (${model}):`, errBody);
      let shortMsg = errBody.slice(0, 200);
      try {
        const parsedErr = JSON.parse(errBody);
        shortMsg = parsedErr?.error?.message || shortMsg;
      } catch {}
      return {
        ok: false,
        status: res.status,
        error: `Gemini (${model}) HTTP ${res.status}: ${shortMsg}`,
      };
    }

    const json = await res.json();
    const rawText: string =
      json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    if (!rawText) {
      return {
        ok: false,
        status: 502,
        error: `Gemini (${model}) returned an empty response.`,
      };
    }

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
      ok: true,
      data: {
        value,
        candidates: candidates.slice(0, 5),
        confidence,
        rawText,
        modelUsed: model,
      },
    };
  } catch (err) {
    clearTimeout(timeoutId);
    const msg =
      err instanceof Error
        ? err.name === "AbortError"
          ? `Gemini (${model}) timed out after 25s.`
          : `Gemini (${model}) error: ${err.message}`
        : "Unknown Gemini error";
    console.error(msg);
    return { ok: false, status: 504, error: msg };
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

  // Gemini Vision AI ONLY (Tesseract fallback temporarily disabled for verification)
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiApiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured on the server. Add it in Vercel Environment Variables and redeploy.",
        engine: "Gemini AI",
      },
      { status: 500 }
    );
  }

  const result = await readWithGemini(file, geminiApiKey, minExpected);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, engine: "Gemini AI" },
      { status: 502 }
    );
  }

  return NextResponse.json({
    fallback: false,
    engine: "Gemini AI",
    ...result.data,
  });
}
