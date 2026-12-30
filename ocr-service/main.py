import os
import re
from typing import Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from paddleocr import PaddleOCR

app = FastAPI(title="FleetLog PaddleOCR Odometer Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_KEY = os.getenv("OCR_SERVICE_API_KEY", "").strip()

# Initialize PaddleOCR once at startup (English + angle classifier for tilted photos)
ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)


def verify_api_key(x_ocr_api_key: Optional[str]):
    if API_KEY and x_ocr_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid OCR API key")


def enhance_dashboard_image(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid image file")

    # Resize large phone photos down for faster inference while keeping digits sharp
    h, w = img.shape[:2]
    max_dim = 1280
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

    # Apply CLAHE contrast enhancement on luminance channel (helps LCD/LED dashboards)
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_ch)
    merged = cv2.merge((l_enhanced, a_ch, b_ch))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def extract_odometer_candidates(
    raw_lines: list[tuple[str, float]],
    min_expected: Optional[int] = None,
) -> tuple[Optional[int], list[int], int]:
    scored: dict[int, float] = {}
    odo_boost_numbers: set[int] = set()

    for idx, (text, conf) in enumerate(raw_lines):
        upper = text.upper()
        # Look for nearby ODO keyword to boost total odometer reading over TRIP meter
        is_odo_line = "ODO" in upper
        is_trip_line = "TRIP" in upper

        cleaned = text.replace(",", "").replace(" ", "")
        matches = re.findall(r"\d{3,7}", cleaned)
        for m in matches:
            num = int(m)
            if num < 100 or num > 9_999_999:
                continue

            score = conf * 100.0
            if is_odo_line:
                score += 40.0
                odo_boost_numbers.add(num)
            if is_trip_line:
                score -= 35.0
            if min_expected is not None:
                if num >= min_expected:
                    score += 30.0
                else:
                    score -= 50.0
            # Longer numbers (5-6 digits) are more likely to be total odometer
            score += min(len(m), 6) * 4.0

            if num not in scored or score > scored[num]:
                scored[num] = score

        # If current line just says "ODO", boost the immediately following line
        if is_odo_line and not matches and idx + 1 < len(raw_lines):
            next_cleaned = raw_lines[idx + 1][0].replace(",", "").replace(" ", "")
            for m in re.findall(r"\d{3,7}", next_cleaned):
                num = int(m)
                if 100 <= num <= 9_999_999:
                    odo_boost_numbers.add(num)
                    scored[num] = scored.get(num, 50.0) + 45.0

    ranked = sorted(scored.keys(), key=lambda n: scored[n], reverse=True)
    if not ranked:
        return None, [], 0

    best = ranked[0]
    best_conf = int(min(99, max(10, round(raw_lines[0][1] * 100)))) if raw_lines else 0
    return best, ranked[:5], best_conf


@app.get("/health")
def health():
    return {"ok": True, "engine": "paddleocr"}


@app.post("/ocr/odometer")
async def read_odometer(
    file: UploadFile = File(...),
    min_expected: Optional[int] = Form(None),
    x_ocr_api_key: Optional[str] = Header(None),
):
    verify_api_key(x_ocr_api_key)

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty image uploaded")

    img = enhance_dashboard_image(contents)
    results = ocr.ocr(img, cls=True)

    raw_lines: list[tuple[str, float]] = []
    if results and results[0]:
        for line in results[0]:
            text, conf = line[1][0], float(line[1][1])
            raw_lines.append((text, conf))

    best_value, candidates, confidence = extract_odometer_candidates(
        raw_lines, min_expected
    )

    return {
        "engine": "paddleocr",
        "value": best_value,
        "candidates": candidates,
        "confidence": confidence,
        "rawText": " | ".join(t for t, _ in raw_lines),
    }

