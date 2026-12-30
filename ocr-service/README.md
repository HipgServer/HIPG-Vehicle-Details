---
title: FleetLog PaddleOCR Odometer Service
emoji: 🚚
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# FleetLog Self-Hosted PaddleOCR Microservice

100% free and unlimited odometer digit reader powered by **PaddleOCR + OpenCV + FastAPI**.

## Endpoints
- `GET /health` → `{ "ok": true, "engine": "paddleocr" }`
- `POST /ocr/odometer` → accepts `file` (multipart image) and optional `min_expected`

## Connect to Vercel
Set in **Vercel → Project Settings → Environment Variables**:
```env
OCR_SERVICE_URL=https://<your-hf-username>-<your-space-name>.hf.space
OCR_SERVICE_API_KEY=your-secret-key   # Optional (must match HF Space secret)
```

If this service is sleeping or unreachable, the Next.js app automatically falls back to in-browser `tesseract.js` OCR.
