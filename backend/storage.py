"""MongoDB storage for the Amharic name-ledger OCR app (with owner scoping + trash)."""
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
    phone: str = ""                 # ስልክ ቁጥር
    photo: str = ""                 # base64 data URL thumbnail
    returned: bool = False          # ተመልሷል / አልተመለሰም
    claim: str = ""                 # ይገባኛል
    quantity: int = 1               # ብዛት
    owner: Optional[str] = None     # user id, or None = public/shared
    source: str = "camera"
    deleted: bool = False
    deleted_at: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class RecordUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    returned: Optional[bool] = None
    claim: Optional[str] = None
    quantity: Optional[int] = None


# fields excluded from list responses to keep payloads light on mobile
LIST_PROJECTION = {"_id": 0}


class Repository:
    def _scope(self, owner: Optional[str], deleted: bool = False) -> dict:
        return {"owner": owner, "deleted": deleted}

    async def insert_many(self, records: List[NameRecord]) -> List[NameRecord]:
        if not records:
            return []
        await db[COLLECTION].insert_many([r.model_dump() for r in records])
        return records

    async def insert(self, record: NameRecord) -> NameRecord:
        await db[COLLECTION].insert_one(record.model_dump())
        return record

    async def list(self, owner: Optional[str], search: Optional[str] = None) -> List[dict]:
        query = self._scope(owner, deleted=False)
        if search:
            query["$or"] = [
                {"full_name": {"$regex": search, "$options": "i"}},
                {"phone": {"$regex": search, "$options": "i"}},
                {"claim": {"$regex": search, "$options": "i"}},
            ]
        pipeline = [
            {"$match": query},
            {"$sort": {"created_at": -1}},
            {"$addFields": {"has_photo": {"$gt": [{"$strLenCP": {"$ifNull": ["$photo", ""]}}, 0]}}},
            {"$project": {"_id": 0, "photo": 0}},
        ]
        return await db[COLLECTION].aggregate(pipeline).to_list(length=5000)

    async def list_trash(self, owner: Optional[str]) -> List[dict]:
        pipeline = [
            {"$match": self._scope(owner, deleted=True)},
            {"$sort": {"deleted_at": -1}},
            {"$addFields": {"has_photo": {"$gt": [{"$strLenCP": {"$ifNull": ["$photo", ""]}}, 0]}}},
            {"$project": {"_id": 0, "photo": 0}},
        ]
        return await db[COLLECTION].aggregate(pipeline).to_list(length=5000)

    async def get(self, record_id: str, owner: Optional[str]) -> Optional[dict]:
        return await db[COLLECTION].find_one({"id": record_id, "owner": owner}, {"_id": 0})

    async def update(self, record_id: str, owner: Optional[str], update: RecordUpdate) -> Optional[dict]:
        target = await db[COLLECTION].find_one({"id": record_id, "owner": owner, "deleted": False}, {"_id": 0})
        if not target:
            return None
        patch = {k: v for k, v in update.model_dump().items() if v is not None}
        if patch:
            await db[COLLECTION].update_one({"id": record_id, "owner": owner, "deleted": False}, {"$set": patch})
        return await self.get(record_id, owner)

    async def set_photo(self, record_id: str, owner: Optional[str], photo: str) -> Optional[dict]:
        res = await db[COLLECTION].update_one(
            {"id": record_id, "owner": owner, "deleted": False}, {"$set": {"photo": photo}})
        if res.matched_count == 0:
            return None
        return await self.get(record_id, owner)

    async def soft_delete(self, record_id: str, owner: Optional[str]) -> bool:
        res = await db[COLLECTION].update_one(
            {"id": record_id, "owner": owner, "deleted": False},
            {"$set": {"deleted": True, "deleted_at": now_iso()}},
        )
        return res.modified_count > 0

    async def restore(self, record_id: str, owner: Optional[str]) -> bool:
        res = await db[COLLECTION].update_one(
            {"id": record_id, "owner": owner, "deleted": True},
            {"$set": {"deleted": False, "deleted_at": None}},
        )
        return res.modified_count > 0

    async def purge(self, record_id: str, owner: Optional[str]) -> bool:
        res = await db[COLLECTION].delete_one({"id": record_id, "owner": owner, "deleted": True})
        return res.deleted_count > 0

    async def empty_trash(self, owner: Optional[str]) -> int:
        res = await db[COLLECTION].delete_many({"owner": owner, "deleted": True})
        return res.deleted_count

    async def stats(self, owner: Optional[str]) -> dict:
        col = db[COLLECTION]
        base = self._scope(owner, deleted=False)
        total = await col.count_documents(base)
        returned = await col.count_documents({**base, "returned": True})
        agg = await col.aggregate([
            {"$match": base},
            {"$group": {"_id": None, "qty": {"$sum": "$quantity"}}},
        ]).to_list(length=1)
        qty = int(agg[0]["qty"]) if agg else 0
        trash = await col.count_documents(self._scope(owner, deleted=True))
        return {
            "total": total,
            "returned": returned,
            "not_returned": total - returned,
            "quantity": qty,
            "trash": trash,
        }


repository = Repository()
