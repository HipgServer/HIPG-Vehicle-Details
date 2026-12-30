# FleetLog Self-Hosted PaddleOCR Microservice

100% free and unlimited odometer digit reader powered by **PaddleOCR + OpenCV + FastAPI**.

## Run Locally (Python 3.10 / 3.11)

```bash
cd ocr-service
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Test health: `http://localhost:8000/health`

## Run with Docker (VPS / Railway / Render / Fly.io)

```bash
cd ocr-service
docker build -t fleetlog-paddleocr .
docker run -d -p 8000:8000 -e OCR_SERVICE_API_KEY=your-secret-key fleetlog-paddleocr
```

## Connect to Next.js / Vercel

Add these environment variables in `.env` (local) and **Vercel → Settings → Environment Variables**:

```env
OCR_SERVICE_URL=https://your-paddleocr-server.com
OCR_SERVICE_API_KEY=your-secret-key   # Optional
```

When `OCR_SERVICE_URL` is configured and online, the app uses **PaddleOCR** automatically. If the Python server is offline or not set up yet, it automatically falls back to **in-browser `tesseract.js` OCR** with zero downtime!

