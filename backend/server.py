import logging
import time
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os  # noqa: E402
from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from ocr_engine import run_ocr  # noqa: E402
from preprocessing import preprocess_image, make_thumbnail  # noqa: E402
from postprocessing import clean_text, compute_metrics  # noqa: E402
from pdf_service import pdf_to_images  # noqa: E402
from storage import (  # noqa: E402
    repository, OCRDocument, PageResult, OCRDocumentSummary,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("ocr")

app = FastAPI(title="Lumen OCR API")
api_router = APIRouter(prefix="/api")

IMAGE_MIMES = {"image/png", "image/jpeg", "image/jpg", "image/webp"}
PDF_MIMES = {"application/pdf"}


@api_router.get("/")
async def root():
    return {"message": "Lumen OCR API", "status": "ok"}


@api_router.post("/ocr", response_model=OCRDocument)
async def perform_ocr(file: UploadFile = File(...)):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file uploaded")

    mime = (file.content_type or "").lower()
    filename = file.filename or "upload"
    is_pdf = mime in PDF_MIMES or filename.lower().endswith(".pdf")
    is_image = mime in IMAGE_MIMES or filename.lower().endswith(
        (".png", ".jpg", ".jpeg", ".webp")
    )

    if not (is_pdf or is_image):
        raise HTTPException(
            status_code=415,
            detail="Unsupported file type. Upload a PNG, JPG, WEBP image or a PDF.",
        )

    start = time.time()
    try:
        if is_pdf:
            page_images = pdf_to_images(content)
            if not page_images:
                raise HTTPException(status_code=400, detail="PDF has no pages")
            file_type = "pdf"
            preview = make_thumbnail(page_images[0])
            raw_pages = page_images
        else:
            file_type = "image"
            preview = make_thumbnail(content)
            raw_pages = [content]

        pages: list[PageResult] = []
        combined_parts: list[str] = []
        confidences: list[int] = []
        language = "Unknown"

        for idx, img_bytes in enumerate(raw_pages, start=1):
            processed = preprocess_image(img_bytes)
            result = await run_ocr(processed)
            text = clean_text(result.get("text", ""))
            metrics = compute_metrics(text)
            conf = result.get("confidence", 0)
            if result.get("language") and result["language"] != "Unknown":
                language = result["language"]
            confidences.append(conf)
            combined_parts.append(text)
            pages.append(PageResult(
                page=idx, text=text, confidence=conf,
                char_count=metrics["char_count"], word_count=metrics["word_count"],
            ))

        full_text = clean_text("\n\n".join(p for p in combined_parts if p))
        total_metrics = compute_metrics(full_text)
        avg_conf = round(sum(confidences) / len(confidences)) if confidences else 0
        processing_ms = int((time.time() - start) * 1000)

        doc = OCRDocument(
            filename=filename,
            file_type=file_type,
            mime_type=mime or ("application/pdf" if is_pdf else "image/png"),
            status="completed",
            preview=preview,
            page_count=len(raw_pages),
            pages=pages,
            full_text=full_text,
            confidence=avg_conf,
            char_count=total_metrics["char_count"],
            word_count=total_metrics["word_count"],
            line_count=total_metrics["line_count"],
            language=language,
            processing_ms=processing_ms,
        )
        await repository.insert(doc)
        return doc

    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        logger.exception("OCR processing failed")
        doc = OCRDocument(
            filename=filename,
            file_type="pdf" if is_pdf else "image",
            mime_type=mime or "application/octet-stream",
            status="failed",
            error=str(exc),
            page_count=0,
            processing_ms=int((time.time() - start) * 1000),
        )
        await repository.insert(doc)
        raise HTTPException(status_code=500, detail=f"OCR failed: {exc}")


@api_router.get("/documents", response_model=list[OCRDocumentSummary])
async def list_documents(search: str | None = None):
    return await repository.list(search=search)


@api_router.get("/documents/{doc_id}", response_model=OCRDocument)
async def get_document(doc_id: str):
    doc = await repository.get(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@api_router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str):
    ok = await repository.delete(doc_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"deleted": True, "id": doc_id}


@api_router.get("/stats")
async def get_stats():
    stats = await repository.stats()
    stats["recent"] = await repository.recent()
    stats["activity"] = await repository.daily_activity()
    return stats


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
