"""OCR + structured record extraction powered by a vision LLM (emergentintegrations)."""
from __future__ import annotations

import json
import os
import re
import uuid
from typing import Dict, List

from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

from preprocessing import to_base64

MODEL_PROVIDER = "openai"
MODEL_NAME = "gpt-4o"

SYSTEM_PROMPT = (
    "You are an OCR and data-extraction engine specialised in Amharic (Ethiopic) "
    "and multilingual name ledgers / lists. You read photos of handwritten or printed "
    "tables of people's names and the items they have borrowed or returned. "
    "Preserve the original Amharic script EXACTLY. Never translate or transliterate names."
)

USER_PROMPT = (
    "Read this image of a name list / ledger and extract one row per person.\n"
    "Respond with ONLY a valid JSON object using exactly these keys:\n"
    "{\n"
    '  "raw_text": "<the full raw extracted text, preserving line breaks>",\n'
    '  "records": [\n'
    '    {"full_name": "<the person\'s name exactly as written>", '
    '"phone": "<phone number for that row if present, else empty string>", '
    '"returned": <true if the row is marked as returned/ተመልሷል or has a tick, else false>, '
    '"quantity": <integer count for that row, default 1 if none>, '
    '"claim": "<text under the ይገባኛል / claim column, else empty string>"}\n'
    "  ]\n"
    "}\n"
    "Rules:\n"
    "- full_name is required for every record; skip header rows and column titles.\n"
    "- phone: capture any digits that look like a phone number, keep them as written.\n"
    "- Keep Amharic characters unchanged.\n"
    "- If you cannot find any names, return an empty records array.\n"
    "- Return nothing outside the JSON object."
)


def _coerce_record(item: dict) -> dict:
    name = str(item.get("full_name", "")).strip()
    returned = bool(item.get("returned", False))
    claim = str(item.get("claim", "") or "").strip()
    phone = str(item.get("phone", "") or "").strip()
    try:
        qty = int(item.get("quantity", 1))
    except (ValueError, TypeError):
        qty = 1
    if qty < 0:
        qty = 1
    return {"full_name": name, "phone": phone, "returned": returned, "claim": claim, "quantity": qty}


def _parse(raw: str) -> Dict:
    raw = (raw or "").strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", raw, re.DOTALL)
    if fence:
        raw = fence.group(1).strip()
    try:
        data = json.loads(raw)
        raw_text = str(data.get("raw_text", ""))
        records = [
            _coerce_record(r)
            for r in data.get("records", [])
            if str(r.get("full_name", "")).strip()
        ]
        return {"raw_text": raw_text, "records": records}
    except (json.JSONDecodeError, ValueError, TypeError):
        # Fallback: treat each non-empty line as a name
        lines = [ln.strip() for ln in raw.split("\n") if ln.strip()]
        records = [_coerce_record({"full_name": ln}) for ln in lines]
        return {"raw_text": raw, "records": records}


async def extract_records(image_bytes_png: bytes) -> Dict:
    """Run OCR on preprocessed PNG bytes. Returns {raw_text, records[]}."""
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
    return _parse(response)
