"""Post-processing pipeline for OCR output.

Cleans up extracted text and derives metrics (characters, words, lines).
"""
from __future__ import annotations

import re
from typing import Dict


def clean_text(text: str) -> str:
    if not text:
        return ""
    # Normalize line endings
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Strip trailing whitespace per line
    lines = [ln.rstrip() for ln in text.split("\n")]
    # Collapse 3+ blank lines into a single blank line
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def compute_metrics(text: str) -> Dict[str, int]:
    chars = len(text)
    words = len(re.findall(r"\b\w+\b", text))
    lines = len([ln for ln in text.split("\n") if ln.strip()]) if text else 0
    return {"char_count": chars, "word_count": words, "line_count": lines}
