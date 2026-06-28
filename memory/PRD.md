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
- Live radio bar (real ET + IL stations, HTML5 audio, volume, now-playing equalizer).
- Sci-fi neon UI + Settings (theme/font/size). Optional JWT login + per-user private ledgers.
- Recycle bin (soft-delete → restore/purge/empty; soft-deleted rows are read-only).
- Records: search, phone (auto-extracted) + photo upload per row, inline editing.
- Tested: iteration_3 suite 12/12 backend + full frontend E2E — 100% pass. Soft-delete read-only fix verified (PATCH/photo on trashed → 404).

## Backlog / Next
- P1: Verify camera on a real phone (headless has none); favorite radio stations.
- P1: CSV/Excel export; bulk "mark all returned".
- P2: Brute-force lockout keys on proxy IP (use email/X-Forwarded-For); silence expected 401 on /auth/me bootstrap.
- P2: Forgot/reset password flow.

## Notes
- Regression suite: /app/backend/tests/test_iteration3_api.py
- Frontend OCR auto-tests must use data-testid="file-input" (camera needs real device/HTTPS getUserMedia).
