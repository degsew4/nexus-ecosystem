"""OCR engine powered by a vision-capable LLM (via emergentintegrations)."""
from __future__ import annotations

import json
import os
import re
import uuid
from typing import Dict

from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

from preprocessing import to_base64

MODEL_PROVIDER = "openai"
MODEL_NAME = "gpt-4o"

SYSTEM_PROMPT = (
    "You are a precise OCR (optical character recognition) engine. "
    "Extract ALL readable text from the given image exactly as it appears. "
    "Preserve the reading order, line breaks, numbers, punctuation and casing. "
    "Do NOT translate, summarize, explain, or add any commentary. "
    "If the image contains no readable text, return an empty string."
)

USER_PROMPT = (
    "Extract every piece of text from this image. "
    "Respond with ONLY a valid JSON object using exactly these keys:\n"
    '{"text": "<the full extracted text with \\n for line breaks>", '
    '"confidence": <integer 0-100 reflecting how legible the text was>, '
    '"language": "<the primary language name, e.g. English>"}\n'
    "Return nothing outside the JSON object."
)


def _parse_response(raw: str) -> Dict:
    raw = (raw or "").strip()
    # Strip markdown fences if present
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", raw, re.DOTALL)
    if fence:
        raw = fence.group(1).strip()
    try:
        data = json.loads(raw)
        text = str(data.get("text", ""))
        confidence = int(data.get("confidence", 0))
        language = str(data.get("language", "Unknown")) or "Unknown"
        confidence = max(0, min(100, confidence))
        return {"text": text, "confidence": confidence, "language": language}
    except (json.JSONDecodeError, ValueError, TypeError):
        # Fall back: treat the whole response as the extracted text
        return {
            "text": raw,
            "confidence": 80 if raw else 0,
            "language": "Unknown",
        }


async def run_ocr(image_bytes_png: bytes) -> Dict:
    """Run OCR on preprocessed PNG bytes. Returns dict(text, confidence, language)."""
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise RuntimeError("EMERGENT_LLM_KEY is not configured")

    chat = LlmChat(
        api_key=api_key,
        session_id=f"ocr-{uuid.uuid4()}",
        system_message=SYSTEM_PROMPT,
    ).with_model(MODEL_PROVIDER, MODEL_NAME)

    image_content = ImageContent(image_base64=to_base64(image_bytes_png))
    message = UserMessage(text=USER_PROMPT, file_contents=[image_content])

    response = await chat.send_message(message)
    return _parse_response(response)
