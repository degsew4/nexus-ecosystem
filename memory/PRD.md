# የአይኔ ብርሃን — Amharic Name-Ledger OCR

## Original Problem Statement
User first supplied a Python OCR project tree, then a Jinja/Bootstrap template for an Amharic
camera-OCR name-ledger app ("የአይኔ ብርሃን"). User approved: replace the previous raw-text OCR app,
keep React + FastAPI + MongoDB stack, do STRUCTURED extraction, save + editable, Amharic UI.

## Architecture
- **Frontend:** React 19 single page (`pages/NameTracker.jsx`), @tanstack/react-query, sonner, lucide-react, Tailwind. Noto Sans Ethiopic for Amharic glyphs; Swiss/Klein-blue accents.
- **Backend:** FastAPI (`server.py`, `ocr_engine.py`, `preprocessing.py`, `storage.py`).
- **OCR:** `emergentintegrations` LlmChat → OpenAI **gpt-4o** vision (EMERGENT_LLM_KEY). Returns JSON {raw_text, records[]}.
- **DB:** MongoDB collection `name_records`.

## Data Model — NameRecord
full_name (str), returned (bool, ተመልሷል/አልተመለሰም), claim (str, ይገባኛል), quantity (int, ብዛት), source, created_at.

## API (all under /api)
- `POST /api/v1/documents/upload` (multipart image + source_type) → {raw_text, count, records[], preview}; persists records.
- `GET /api/v1/records?search=` ; `POST /api/v1/records` (blank row)
- `PATCH /api/v1/records/{id}` (full_name/returned/claim/quantity) ; `DELETE /api/v1/records/{id}`
- `GET /api/v1/stats` → {total, returned, not_returned, quantity}

## Implemented (2026-06-26)
- Camera capture (getUserMedia) + file upload → vision OCR → structured rows auto-filled.
- Editable records table (inline name/claim/quantity edits, returned/not-returned toggles, add/delete rows).
- Stats cards (total / returned / not-returned / total quantity), upload progress, Amharic UI.
- Tested: 13/13 backend pytest + full frontend flow (file-upload path) — 100% pass.

## Backlog / Next
- P1: Camera tested only on real device (headless has no camera) — verify on phone/HTTPS.
- P1: Export list to CSV/Excel; bulk mark-returned.
- P2: Better OCR fallback filtering (avoid header lines becoming records); search box in UI.
- P2: Auth + per-user ledgers; offline/PWA capture.

## Notes
- Regression suite: /app/backend/tests/test_name_ledger_api.py
- For automated frontend tests use data-testid="file-input" (camera unavailable in headless).
