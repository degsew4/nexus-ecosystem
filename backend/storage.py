"""MongoDB storage repository and document models for the OCR app."""
from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

COLLECTION = "ocr_documents"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class PageResult(BaseModel):
    page: int
    text: str = ""
    confidence: int = 0
    char_count: int = 0
    word_count: int = 0


class OCRDocument(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    filename: str
    file_type: str            # "image" | "pdf"
    mime_type: str
    status: str = "completed"  # "completed" | "failed"
    error: Optional[str] = None
    preview: Optional[str] = None  # base64 data URL of first page / image
    page_count: int = 1
    pages: List[PageResult] = Field(default_factory=list)
    full_text: str = ""
    confidence: int = 0
    char_count: int = 0
    word_count: int = 0
    line_count: int = 0
    language: str = "Unknown"
    processing_ms: int = 0
    created_at: str = Field(default_factory=now_iso)


class OCRDocumentSummary(BaseModel):
    """Lightweight view for lists (no heavy preview / full text)."""
    id: str
    filename: str
    file_type: str
    status: str
    page_count: int
    confidence: int
    char_count: int
    word_count: int
    language: str
    processing_ms: int
    created_at: str


class Repository:
    async def insert(self, doc: OCRDocument) -> OCRDocument:
        await db[COLLECTION].insert_one(doc.model_dump())
        return doc

    async def get(self, doc_id: str) -> Optional[OCRDocument]:
        raw = await db[COLLECTION].find_one({"id": doc_id}, {"_id": 0})
        return OCRDocument(**raw) if raw else None

    async def list(self, search: Optional[str] = None, limit: int = 200) -> List[dict]:
        query = {}
        if search:
            query = {
                "$or": [
                    {"filename": {"$regex": search, "$options": "i"}},
                    {"full_text": {"$regex": search, "$options": "i"}},
                ]
            }
        projection = {
            "_id": 0, "preview": 0, "pages": 0, "full_text": 0,
        }
        cursor = db[COLLECTION].find(query, projection).sort("created_at", -1).limit(limit)
        return await cursor.to_list(length=limit)

    async def delete(self, doc_id: str) -> bool:
        res = await db[COLLECTION].delete_one({"id": doc_id})
        return res.deleted_count > 0

    async def stats(self) -> dict:
        col = db[COLLECTION]
        total = await col.count_documents({})
        completed = await col.count_documents({"status": "completed"})
        failed = await col.count_documents({"status": "failed"})

        agg = await col.aggregate([
            {"$match": {"status": "completed"}},
            {"$group": {
                "_id": None,
                "total_chars": {"$sum": "$char_count"},
                "total_words": {"$sum": "$word_count"},
                "total_pages": {"$sum": "$page_count"},
                "avg_confidence": {"$avg": "$confidence"},
            }},
        ]).to_list(length=1)
        a = agg[0] if agg else {}

        return {
            "total_documents": total,
            "completed": completed,
            "failed": failed,
            "success_rate": round((completed / total) * 100, 1) if total else 0.0,
            "total_chars": int(a.get("total_chars", 0) or 0),
            "total_words": int(a.get("total_words", 0) or 0),
            "total_pages": int(a.get("total_pages", 0) or 0),
            "avg_confidence": round(a.get("avg_confidence", 0) or 0, 1),
        }

    async def recent(self, limit: int = 6) -> List[dict]:
        projection = {"_id": 0, "preview": 0, "pages": 0, "full_text": 0}
        cursor = db[COLLECTION].find({}, projection).sort("created_at", -1).limit(limit)
        return await cursor.to_list(length=limit)

    async def daily_activity(self, days: int = 14) -> List[dict]:
        col = db[COLLECTION]
        agg = await col.aggregate([
            {"$group": {
                "_id": {"$substr": ["$created_at", 0, 10]},
                "count": {"$sum": 1},
                "chars": {"$sum": "$char_count"},
            }},
            {"$sort": {"_id": 1}},
        ]).to_list(length=365)
        return [{"date": r["_id"], "count": r["count"], "chars": r["chars"]} for r in agg][-days:]


repository = Repository()
