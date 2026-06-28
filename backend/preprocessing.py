"""Image preprocessing pipeline for OCR.

Normalizes uploaded images: corrects orientation, converts to RGB,
applies light enhancement (contrast / sharpness) and bounds the size
to keep payloads to the vision model reasonable.
"""
from __future__ import annotations

import base64
import io

from PIL import Image, ImageOps, ImageEnhance

MAX_DIMENSION = 2200  # px on the longest side


def _load(image_bytes: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(image_bytes))
    # Use first frame for animated formats
    if getattr(img, "is_animated", False):
        img.seek(0)
    img = ImageOps.exif_transpose(img)  # honor camera orientation
    return img.convert("RGB")


def preprocess_image(image_bytes: bytes, enhance: bool = True) -> bytes:
    """Return cleaned PNG bytes ready for OCR."""
    img = _load(image_bytes)

    # Bound size
    longest = max(img.size)
    if longest > MAX_DIMENSION:
        scale = MAX_DIMENSION / longest
        new_size = (int(img.width * scale), int(img.height * scale))
        img = img.resize(new_size, Image.LANCZOS)

    if enhance:
        img = ImageOps.autocontrast(img, cutoff=1)
        img = ImageEnhance.Sharpness(img).enhance(1.4)
        img = ImageEnhance.Contrast(img).enhance(1.1)

    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def to_base64(image_bytes: bytes) -> str:
    return base64.b64encode(image_bytes).decode("utf-8")


def make_thumbnail(image_bytes: bytes, max_side: int = 1400) -> str:
    """Return a base64 PNG suitable for previewing in the UI."""
    img = _load(image_bytes)
    longest = max(img.size)
    if longest > max_side:
        scale = max_side / longest
        img = img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("utf-8")
