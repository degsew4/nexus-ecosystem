# Lumen OCR — PRD

## Original Problem Statement
User supplied a Python project directory tree for an OCR (Optical Character Recognition) application (api/routes, OCR engine, preprocessing pipeline, postprocessing pipeline, storage repository, pdf_service, dashboard). No textual requirements. Built as a full-stack OCR web app.

## Architecture
- **Frontend:** React 19, react-router-dom v7, @tanstack/react-query, recharts, lucide-react, sonner. Swiss / high-contrast design (Cabinet Grotesk + IBM Plex Sans/Mono, sharp edges, International Klein Blue accent).
- **Backend:** FastAPI (modular: server.py, ocr_engine.py, preprocessing.py, postprocessing.py, pdf_service.py, storage.py).
- **OCR:** AI vision via `emergentintegrations` LlmChat → OpenAI **gpt-4o**, using `EMERGENT_LLM_KEY`. Returns JSON {text, confidence, language}.
- **PDF:** PyMuPDF renders pages → PNG → OCR per page.
- **DB:** MongoDB, collection `ocr_documents`.

## Core Requirements (static)
- Upload image (PNG/JPG/WEBP) or PDF → extract text → show with confidence score.
- Persist documents; browse archive with search; per-doc split-pane detail (preview + text).
- Dashboard with stats + activity chart.

## API
- `POST /api/ocr` (multipart file) → OCRDocument
- `GET /api/documents?search=` → summaries
- `GET /api/documents/{id}` → full doc (+preview, pages)
- `DELETE /api/documents/{id}`
- `GET /api/stats` → totals, success_rate, recent[], activity[]

## Implemented (2026-06-26)
- Full OCR pipeline (image + multi-page PDF), preprocessing (autocontrast/sharpness/resize), postprocessing (clean text + metrics).
- Scan page (drag/drop upload, scanline animation, copy/download), Documents archive (search, delete), Dashboard (stat cards, area chart, recent), Document detail (resizable split-pane, zoom).
- Tested: 12/12 backend pytest + full frontend Playwright flows — 100% pass.

## Backlog / Next
- P1: Batch upload (multiple files at once); export to PDF/DOCX/CSV.
- P1: Bounding-box overlay on original image (word-level positions).
- P2: Language/model selector; auth + per-user document scoping.
- P2: Avoid persisting failed docs on transient API errors; refine OCR confidence fallback.
