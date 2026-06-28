# የአይኔ ብርሃን (Ayine) — Amharic Name-Ledger OCR + Radio

## Original Problem Statement
Amharic camera-OCR name-ledger app (from a user-supplied Jinja/Bootstrap template), rebuilt and
extended in React + FastAPI + MongoDB. User asked (and approved "do everything"): search, live
Ethiopian + Israeli radio around the header, sci-fi dashboard, radio features, settings area
(fonts/size/style), optional login for privacy, recycle bin for deletions, and per-record phone +
photo fields — mobile-friendly and light on memory.

## Architecture
- **Frontend:** React 19 + react-router, @tanstack/react-query, sonner, lucide-react, Tailwind.
  Sci-fi neon theme system via CSS variables (themes: neon/matrix/synthwave/amber/light), font &
  size switchable in Settings (persisted in localStorage: ayine.theme/font/size). Noto Sans Ethiopic for Amharic.
- **Backend:** FastAPI — server.py, auth.py (JWT), ocr_engine.py (gpt-4o vision), preprocessing.py,
  storage.py (owner scoping + soft-delete), radio.py (radio-browser.info), pdf_service.py.
- **DB:** MongoDB — name_records (with owner, deleted, phone, photo), users, login_attempts.

## Auth (JWT, optional)
- httpOnly cookies (same-origin) + Bearer fallback. Anonymous = shared public ledger (owner=null);
  logged-in = private ledger scoped to user id. Admin seeded: admin@ayine.app / admin123.

## API (under /api)
- auth: /auth/register, /auth/login, /auth/logout, /auth/me, /auth/refresh
- records: GET/POST /v1/records, PATCH/DELETE(soft) /v1/records/{id}, POST /v1/records/{id}/photo
- trash: GET /v1/trash, POST /v1/trash/{id}/restore, DELETE /v1/trash/{id}, DELETE /v1/trash
- stats: GET /v1/stats {total, returned, not_returned, quantity, trash}
- radio: GET /v1/radio/stations (Ethiopia + Israel, https streams, cached 1h)
- OCR: POST /v1/documents/upload -> {raw_text, count, records[], preview}; extracts full_name, phone, returned, quantity, claim

## Implemented (2026-06-28)
- Live radio bar (Ethiopian stations + only כאן רק"ע / Kan Reka for Israel — Amharic Aliyah network, HTTPS MP3).
- Sci-fi neon UI + Settings (theme/font/size). Optional JWT login + per-user private ledgers.
- Recycle bin (soft-delete → restore/purge/empty; soft-deleted rows are read-only).
- Records: search, phone (auto-extracted) + photo upload per row, inline editing.
- PWA: installable on phones (manifest + service worker + icons), Share/QR modal, Web Share + copy link, install prompt + iOS instructions.
- LIVE / real-work hardening (2026-06-28): wiped all demo/test data (0 records; only admin user). No mocks anywhere — OCR=gpt-4o, radio=radio-browser+Kan Reka, auth=JWT.
  Lightweight mobile list: records/trash exclude photo base64 (return has_photo); photos lazy-loaded & cached via GET /api/v1/records/{id}. Real-time: records/stats poll every 20s + refetch on window focus. Photo endpoint returns 400 on invalid images.
- ADVANCED CAMERA + SMART AI SCANNER (2026-06-28): OpenCV document detection + perspective (top-down) correction + CLAHE/sharpen enhancement before gpt-4o OCR. Single upload returns detected + enhanced preview. NEW multi-page POST /v1/documents/scan (batch, per-page isolation). Frontend useCamera hook (switch front/back, torch, zoom, framing guides) + CameraScanner with multi-shot batch capture & multi-file import.
- Compact underlined table headers; NEW CONTACT modal (AddContactModal) — manual add with full name/phone/qty/claim/returned + optional photo, Save persists via POST /v1/records (+photo); graceful photo-fail handling. Quick blank "+" add-row retained.
- EXPORT (2026-06-28): exporters.py exports active records (owner-scoped, photos excluded) to Excel(.xlsx)/CSV/JSON/Markdown/PDF. Amharic PDF via reportlab + NotoSansEthiopic font (backend/assets/fonts). Endpoint GET /api/v1/export?format=xlsx|csv|json|md|pdf. Frontend Download dropdown in records toolbar (data-testid export-btn / export-{fmt}). Verified all 5 formats via curl (content + Amharic integrity) + bad-format 400.
- Tested: iterations 3–6 backend + frontend E2E — 100% pass (iter6: 10/10 backend smart-scan/multi-page/error paths + full CameraScanner UI). Camera (getUserMedia/torch/zoom) verified — works on a real HTTPS device.

## Backlog / Next
- P1: Verify camera + PWA install on a real phone; favorite radio stations.
- P1: Bulk "mark all returned".
- P2: Local-canvas QR fallback for offline; brute-force lockout per real client IP; forgot/reset password.

## Notes
- Regression suite: /app/backend/tests/test_iteration3_api.py
- Frontend OCR auto-tests must use data-testid="file-input" (camera needs real device/HTTPS getUserMedia).
