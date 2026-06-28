import logging
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os  # noqa: E402
from fastapi import FastAPI, APIRouter, UploadFile, File, Form, HTTPException  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from ocr_engine import extract_records  # noqa: E402
from preprocessing import preprocess_image, make_thumbnail  # noqa: E402
from storage import repository, NameRecord, RecordUpdate  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("ocr")

app = FastAPI(title="Eye-Light OCR API")
api_router = APIRouter(prefix="/api")

IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp")


@api_router.get("/")
async def root():
    return {"message": "Eye-Light name-ledger OCR API", "status": "ok"}


@api_router.post("/v1/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    source_type: str = Form("camera"),
):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file uploaded")

    filename = (file.filename or "capture.jpg").lower()
    mime = (file.content_type or "").lower()
    if not (mime.startswith("image/") or filename.endswith(IMAGE_EXTS)):
        raise HTTPException(status_code=415, detail="Only image files are supported")

    try:
        processed = preprocess_image(content)
        result = await extract_records(processed)
    except Exception as exc:  # noqa: BLE001
        logger.exception("OCR extraction failed")
        raise HTTPException(status_code=500, detail=f"OCR failed: {exc}")

    preview = make_thumbnail(content)
    records = [
        NameRecord(source=source_type, **r) for r in result.get("records", [])
    ]
    await repository.insert_many(records)

    return {
        "raw_text": result.get("raw_text", ""),
        "count": len(records),
        "records": [r.model_dump() for r in records],
        "preview": preview,
    }


@api_router.get("/v1/records")
async def list_records(search: str | None = None):
    return await repository.list(search=search)


@api_router.post("/v1/records", response_model=NameRecord)
async def create_record(record: NameRecord):
    return await repository.insert(record)


@api_router.patch("/v1/records/{record_id}")
async def update_record(record_id: str, update: RecordUpdate):
    doc = await repository.update(record_id, update)
    if not doc:
        raise HTTPException(status_code=404, detail="Record not found")
    return doc


@api_router.delete("/v1/records/{record_id}")
async def delete_record(record_id: str):
    ok = await repository.delete(record_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"deleted": True, "id": record_id}


@api_router.get("/v1/stats")
async def get_stats():
    return await repository.stats()


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
