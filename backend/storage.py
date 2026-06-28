"""MongoDB storage for the Amharic name-ledger OCR app."""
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

COLLECTION = "name_records"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class NameRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    full_name: str = ""
    returned: bool = False          # ተመልሷል / አልተመለሰም
    claim: str = ""                 # ይገባኛል
    quantity: int = 1               # ብዛት
    source: str = "camera"
    created_at: str = Field(default_factory=now_iso)


class RecordUpdate(BaseModel):
    full_name: Optional[str] = None
    returned: Optional[bool] = None
    claim: Optional[str] = None
    quantity: Optional[int] = None


class Repository:
    async def insert_many(self, records: List[NameRecord]) -> List[NameRecord]:
        if not records:
            return []
        await db[COLLECTION].insert_many([r.model_dump() for r in records])
        return records

    async def insert(self, record: NameRecord) -> NameRecord:
        await db[COLLECTION].insert_one(record.model_dump())
        return record

    async def list(self, search: Optional[str] = None) -> List[dict]:
        query = {}
        if search:
            query = {"full_name": {"$regex": search, "$options": "i"}}
        cursor = db[COLLECTION].find(query, {"_id": 0}).sort("created_at", -1)
        return await cursor.to_list(length=5000)

    async def get(self, record_id: str) -> Optional[dict]:
        return await db[COLLECTION].find_one({"id": record_id}, {"_id": 0})

    async def update(self, record_id: str, update: RecordUpdate) -> Optional[dict]:
        patch = {k: v for k, v in update.model_dump().items() if v is not None}
        if not patch:
            return await self.get(record_id)
        await db[COLLECTION].update_one({"id": record_id}, {"$set": patch})
        return await self.get(record_id)

    async def delete(self, record_id: str) -> bool:
        res = await db[COLLECTION].delete_one({"id": record_id})
        return res.deleted_count > 0

    async def stats(self) -> dict:
        col = db[COLLECTION]
        total = await col.count_documents({})
        returned = await col.count_documents({"returned": True})
        not_returned = await col.count_documents({"returned": False})
        agg = await col.aggregate([
            {"$group": {"_id": None, "qty": {"$sum": "$quantity"}}},
        ]).to_list(length=1)
        qty = int(agg[0]["qty"]) if agg else 0
        return {
            "total": total,
            "returned": returned,
            "not_returned": not_returned,
            "quantity": qty,
        }


repository = Repository()
