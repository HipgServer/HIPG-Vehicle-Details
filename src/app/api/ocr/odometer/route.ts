import { NextResponse } from "next/server";

// Gemini API OCR is temporarily on hold while using in-browser Tesseract.js OCR.
export async function POST() {
  return NextResponse.json({
    fallback: true,
    reason: "Gemini API paused; using local Tesseract.js OCR",
  });
}
