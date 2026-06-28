"""PDF service: render PDF pages to PNG image bytes using PyMuPDF."""
from __future__ import annotations

from typing import List

import fitz  # PyMuPDF


def pdf_to_images(pdf_bytes: bytes, dpi: int = 200, max_pages: int = 15) -> List[bytes]:
    """Render each PDF page to PNG bytes."""
    images: List[bytes] = []
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        zoom = dpi / 72.0
        matrix = fitz.Matrix(zoom, zoom)
        for page in doc:
            if len(images) >= max_pages:
                break
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            images.append(pix.tobytes("png"))
    finally:
        doc.close()
    return images
