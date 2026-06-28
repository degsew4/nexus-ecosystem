import logging
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os  # noqa: E402
from typing import Optional, List  # noqa: E402
from fastapi import FastAPI, APIRouter, UploadFile, File, Form, HTTPException, Depends  # noqa: E402
from fastapi.responses import Response  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from ocr_engine import extract_records  # noqa: E402
from exporters import export_records  # noqa: E402
from preprocessing import make_thumbnail  # noqa: E402
from scanner import smart_scan  # noqa: E402
from storage import repository, NameRecord, RecordUpdate  # noqa: E402
from auth import auth_router, seed_admin, get_optional_user  # noqa: E402
from radio import get_stations  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("ayine")

app = FastAPI(title="Ayine-Light OCR API")
api_router = APIRouter(prefix="/api")

IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp")


def owner_of(user: Optional[dict]) -> Optional[str]:
    return user["id"] if user else None


@api_router.get("/")
async def root():
    return {"message": "Ayine-Light name-ledger OCR API", "status": "ok"}


# ---------------- Radio ----------------
@api_router.get("/v1/radio/stations")
async def radio_stations():
    try:
        return {"stations": await get_stations()}
    except Exception as exc:  # noqa: BLE001
        logger.warning("radio fetch failed: %s", exc)
        raise HTTPException(status_code=502, detail="Radio service unavailable")


# ---------------- OCR upload (single image, smart-scanned) ----------------
@api_router.post("/v1/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    source_type: str = Form("camera"),
    user: Optional[dict] = Depends(get_optional_user),
):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file uploaded")

    filename = (file.filename or "capture.jpg").lower()
    mime = (file.content_type or "").lower()
    if not (mime.startswith("image/") or filename.endswith(IMAGE_EXTS)):
        raise HTTPException(status_code=415, detail="Only image files are supported")

    try:
        scan = smart_scan(content)
    except ValueError:
        raise HTTPException(status_code=400, detail="Unsupported or corrupt image")
    except Exception:  # noqa: BLE001
        logger.exception("Smart scan failed")
        raise HTTPException(status_code=500, detail="Document scan failed")

    try:
        result = await extract_records(scan["processed_png"])
    except Exception as exc:  # noqa: BLE001
        logger.exception("OCR extraction failed")
        raise HTTPException(status_code=500, detail=f"OCR failed: {exc}")

    owner = owner_of(user)
    records = [NameRecord(source=source_type, owner=owner, **r) for r in result.get("records", [])]
    await repository.insert_many(records)

    return {
        "raw_text": result.get("raw_text", ""),
        "count": len(records),
        "records": [r.model_dump() for r in records],
        "preview": scan["preview"],
        "detected": scan["detected"],
    }


# ---------------- Multi-page smart scan ----------------
@api_router.post("/v1/documents/scan")
async def scan_documents(
    files: List[UploadFile] = File(...),
    source_type: str = Form("camera"),
    user: Optional[dict] = Depends(get_optional_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files uploaded")

    owner = owner_of(user)
    pages = []
    all_records: list[NameRecord] = []

    for idx, f in enumerate(files, start=1):
        content = await f.read()
        if not content:
            continue
        try:
            scan = smart_scan(content)
        except Exception:  # noqa: BLE001
            pages.append({"index": idx, "error": "invalid image", "raw_text": "",
                          "preview": None, "detected": False, "count": 0})
            continue
        try:
            result = await extract_records(scan["processed_png"])
        except Exception as exc:  # noqa: BLE001
            logger.exception("OCR failed on page %s", idx)
            pages.append({"index": idx, "error": f"ocr failed: {exc}", "raw_text": "",
                          "preview": scan["preview"], "detected": scan["detected"], "count": 0})
            continue
        recs = [NameRecord(source=source_type, owner=owner, **r) for r in result.get("records", [])]
        all_records.extend(recs)
        pages.append({
            "index": idx,
            "raw_text": result.get("raw_text", ""),
            "preview": scan["preview"],
            "detected": scan["detected"],
            "count": len(recs),
        })

    await repository.insert_many(all_records)
    return {
        "pages": pages,
        "count": len(all_records),
        "records": [r.model_dump() for r in all_records],
        "raw_text": "\n\n".join(p.get("raw_text", "") for p in pages if p.get("raw_text")),
    }


# ---------------- Records ----------------
@api_router.get("/v1/records")
async def list_records(search: str | None = None, user: Optional[dict] = Depends(get_optional_user)):
    return await repository.list(owner_of(user), search=search)


@api_router.get("/v1/export")
async def export_records_endpoint(format: str = "xlsx", user: Optional[dict] = Depends(get_optional_user)):
    records = await repository.list(owner_of(user))
    try:
        content, media_type, filename = export_records(records, format)
    except ValueError:
        raise HTTPException(status_code=400, detail="Unsupported export format")
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@api_router.get("/v1/records/{record_id}")
async def get_record(record_id: str, user: Optional[dict] = Depends(get_optional_user)):
    doc = await repository.get(record_id, owner_of(user))
    if not doc:
        raise HTTPException(status_code=404, detail="Record not found")
    return doc


@api_router.post("/v1/records", response_model=NameRecord)
async def create_record(record: NameRecord, user: Optional[dict] = Depends(get_optional_user)):
    record.owner = owner_of(user)
    return await repository.insert(record)


@api_router.patch("/v1/records/{record_id}")
async def update_record(record_id: str, update: RecordUpdate, user: Optional[dict] = Depends(get_optional_user)):
    doc = await repository.update(record_id, owner_of(user), update)
    if not doc:
        raise HTTPException(status_code=404, detail="Record not found")
    return doc


@api_router.post("/v1/records/{record_id}/photo")
async def set_record_photo(record_id: str, file: UploadFile = File(...), user: Optional[dict] = Depends(get_optional_user)):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file")
    try:
        thumb = make_thumbnail(content, max_side=420)
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="Invalid image file")
    doc = await repository.set_photo(record_id, owner_of(user), thumb)
    if not doc:
        raise HTTPException(status_code=404, detail="Record not found")
    return doc


@api_router.delete("/v1/records/{record_id}")
async def delete_record(record_id: str, user: Optional[dict] = Depends(get_optional_user)):
    ok = await repository.soft_delete(record_id, owner_of(user))
    if not ok:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"deleted": True, "id": record_id}


# ---------------- Trash / recycle bin ----------------
@api_router.get("/v1/trash")
async def list_trash(user: Optional[dict] = Depends(get_optional_user)):
    return await repository.list_trash(owner_of(user))


@api_router.post("/v1/trash/{record_id}/restore")
async def restore_record(record_id: str, user: Optional[dict] = Depends(get_optional_user)):
    ok = await repository.restore(record_id, owner_of(user))
    if not ok:
        raise HTTPException(status_code=404, detail="Record not found in trash")
    return {"restored": True, "id": record_id}


@api_router.delete("/v1/trash/{record_id}")
async def purge_record(record_id: str, user: Optional[dict] = Depends(get_optional_user)):
    ok = await repository.purge(record_id, owner_of(user))
    if not ok:
        raise HTTPException(status_code=404, detail="Record not found in trash")
    return {"purged": True, "id": record_id}


@api_router.delete("/v1/trash")
async def empty_trash(user: Optional[dict] = Depends(get_optional_user)):
    n = await repository.empty_trash(owner_of(user))
    return {"emptied": n}


# ---------------- Stats ----------------
@api_router.get("/v1/stats")
async def get_stats(user: Optional[dict] = Depends(get_optional_user)):
    return await repository.stats(owner_of(user))


app.include_router(api_router)
app.include_router(auth_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def _startup():
    await seed_admin()
