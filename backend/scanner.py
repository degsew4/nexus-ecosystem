"""Smart document scanner: detect a document in a photo, correct perspective
(top-down warp) and enhance it for OCR. Uses OpenCV; falls back gracefully
to a Pillow enhancement when no clear document quadrilateral is found.
"""
from __future__ import annotations

import base64
import io
from typing import Dict

import cv2
import numpy as np
from PIL import Image, ImageOps, ImageEnhance

MAX_DIM = 2200
PROC_WIDTH = 800  # downscale width used only for contour detection


def _to_cv(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unsupported or corrupt image")
    return img


def _order_points(pts: np.ndarray) -> np.ndarray:
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]        # top-left
    rect[2] = pts[np.argmax(s)]        # bottom-right
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]     # top-right
    rect[3] = pts[np.argmax(diff)]     # bottom-left
    return rect


def _four_point_transform(image: np.ndarray, pts: np.ndarray) -> np.ndarray:
    rect = _order_points(pts)
    (tl, tr, br, bl) = rect
    widthA = np.linalg.norm(br - bl)
    widthB = np.linalg.norm(tr - tl)
    heightA = np.linalg.norm(tr - br)
    heightB = np.linalg.norm(tl - bl)
    maxW = max(int(widthA), int(widthB))
    maxH = max(int(heightA), int(heightB))
    if maxW < 10 or maxH < 10:
        return image
    dst = np.array([[0, 0], [maxW - 1, 0], [maxW - 1, maxH - 1], [0, maxH - 1]], dtype="float32")
    M = cv2.getPerspectiveTransform(rect, dst)
    return cv2.warpPerspective(image, M, (maxW, maxH))


def _find_document(img: np.ndarray) -> np.ndarray | None:
    """Return the 4 document corners in original-image coordinates, or None."""
    h, w = img.shape[:2]
    ratio = w / float(PROC_WIDTH)
    small = cv2.resize(img, (PROC_WIDTH, int(h / ratio)))

    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (5, 5), 0)
    edged = cv2.Canny(gray, 60, 180)
    edged = cv2.dilate(edged, np.ones((3, 3), np.uint8), iterations=1)

    contours, _ = cv2.findContours(edged, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:6]
    small_area = small.shape[0] * small.shape[1]

    for c in contours:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4 and cv2.contourArea(approx) > 0.20 * small_area:
            if cv2.isContourConvex(approx):
                return approx.reshape(4, 2) * ratio
    return None


def _enhance(img: np.ndarray) -> np.ndarray:
    """Boost legibility while keeping colour (good for handwriting + Amharic)."""
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l = clahe.apply(l)
    merged = cv2.merge((l, a, b))
    out = cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)
    # mild sharpen
    blur = cv2.GaussianBlur(out, (0, 0), 2)
    return cv2.addWeighted(out, 1.4, blur, -0.4, 0)


def _encode_png(img: np.ndarray) -> bytes:
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    pil = Image.fromarray(rgb)
    longest = max(pil.size)
    if longest > MAX_DIM:
        scale = MAX_DIM / longest
        pil = pil.resize((int(pil.width * scale), int(pil.height * scale)), Image.LANCZOS)
    buf = io.BytesIO()
    pil.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _preview(img: np.ndarray, max_side: int = 1100) -> str:
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    pil = Image.fromarray(rgb)
    longest = max(pil.size)
    if longest > max_side:
        scale = max_side / longest
        pil = pil.resize((int(pil.width * scale), int(pil.height * scale)), Image.LANCZOS)
    buf = io.BytesIO()
    pil.save(buf, format="JPEG", quality=85, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("utf-8")


def smart_scan(image_bytes: bytes) -> Dict:
    """Detect document, correct perspective, enhance.

    Returns: {processed_png: bytes, preview: data-url, detected: bool}
    """
    try:
        img = _to_cv(image_bytes)
    except ValueError:
        raise

    corners = _find_document(img)
    detected = corners is not None
    warped = _four_point_transform(img, corners.astype("float32")) if detected else img
    enhanced = _enhance(warped)
    return {
        "processed_png": _encode_png(enhanced),
        "preview": _preview(enhanced),
        "detected": detected,
    }
