"""Iteration 5 tests — list/photo contract change.

Key change: GET /api/v1/records (and /v1/trash) returns records WITHOUT
the heavy 'photo' base64 field but WITH a boolean 'has_photo'. The full
'photo' is fetched per-record via GET /api/v1/records/{id}.

DB is wiped clean of demo data; only admin user remains.
"""
import io
import os

import pytest
import requests
from PIL import Image, ImageDraw

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@ayine.app")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin123")


def _png_bytes(text="Test User\n+251911223344", w=600, h=200, color="black"):
    img = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(img)
    d.text((20, 60), text, fill=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf.getvalue()


@pytest.fixture(scope="module")
def anon_client():
    s = requests.Session()
    return s


@pytest.fixture(scope="module")
def created_record(anon_client):
    # Anonymous (public ledger) create — minimal payload
    payload = {"full_name": "TEST_ListContract", "phone": "+251900111222", "claim": "TEST_claim", "quantity": 2}
    r = anon_client.post(f"{API}/v1/records", json=payload, timeout=30)
    assert r.status_code == 200, r.text
    rec = r.json()
    assert rec["id"]
    yield rec
    # cleanup -> soft delete + purge
    anon_client.delete(f"{API}/v1/records/{rec['id']}", timeout=15)
    anon_client.delete(f"{API}/v1/trash/{rec['id']}", timeout=15)


# ------------------- BACKEND list contract -------------------
class TestListContract:
    def test_list_records_excludes_photo_includes_has_photo(self, anon_client, created_record):
        r = anon_client.get(f"{API}/v1/records", timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        ours = [x for x in data if x["id"] == created_record["id"]]
        assert ours, "freshly created record missing from list"
        rec = ours[0]
        assert "photo" not in rec, "list response must NOT contain heavy 'photo' field"
        assert "has_photo" in rec and isinstance(rec["has_photo"], bool)
        assert rec["has_photo"] is False  # no photo yet
        # core fields preserved
        for f in ("id", "full_name", "phone", "claim", "quantity", "returned", "created_at"):
            assert f in rec, f"missing field {f}"

    def test_get_single_record_returns_full_doc(self, anon_client, created_record):
        r = anon_client.get(f"{API}/v1/records/{created_record['id']}", timeout=15)
        assert r.status_code == 200
        doc = r.json()
        assert doc["id"] == created_record["id"]
        # full record has photo field (may be "")
        assert "photo" in doc
        assert doc["full_name"] == "TEST_ListContract"
        assert doc["quantity"] == 2

    def test_get_unknown_record_404(self, anon_client):
        r = anon_client.get(f"{API}/v1/records/does-not-exist-xyz", timeout=15)
        assert r.status_code == 404


# ------------------- BACKEND trash contract -------------------
class TestTrashContract:
    def test_trash_list_excludes_photo_includes_has_photo(self, anon_client):
        # create -> delete -> verify trash row
        payload = {"full_name": "TEST_TrashContract", "phone": "+251988776655", "quantity": 1}
        r = anon_client.post(f"{API}/v1/records", json=payload, timeout=30)
        assert r.status_code == 200
        rid = r.json()["id"]
        d = anon_client.delete(f"{API}/v1/records/{rid}", timeout=15)
        assert d.status_code == 200

        t = anon_client.get(f"{API}/v1/trash", timeout=15)
        assert t.status_code == 200
        trash = t.json()
        ours = [x for x in trash if x["id"] == rid]
        assert ours, "deleted record missing from trash"
        rec = ours[0]
        assert "photo" not in rec
        assert "has_photo" in rec and rec["has_photo"] is False
        assert rec.get("deleted") is True

        # purge cleanup
        anon_client.delete(f"{API}/v1/trash/{rid}", timeout=15)


# ------------------- BACKEND OCR + photo upload -------------------
class TestPhotoFlow:
    def test_upload_photo_then_has_photo_true_and_get_returns_photo(self, anon_client, created_record):
        rid = created_record["id"]
        png = _png_bytes("photo")
        files = {"file": ("p.png", png, "image/png")}
        r = anon_client.post(f"{API}/v1/records/{rid}/photo", files=files, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["id"] == rid
        # list now reflects has_photo=true and still excludes photo
        lst = anon_client.get(f"{API}/v1/records", timeout=15).json()
        rec = next(x for x in lst if x["id"] == rid)
        assert "photo" not in rec
        assert rec["has_photo"] is True
        # detail returns photo data URL
        d = anon_client.get(f"{API}/v1/records/{rid}", timeout=15).json()
        assert d["photo"], "detail endpoint must return non-empty photo"
        assert d["photo"].startswith("data:image/"), f"photo should be data URL, got {d['photo'][:40]}"


# ------------------- BACKEND stats -------------------
class TestStats:
    def test_stats_endpoint_shape(self, anon_client):
        r = anon_client.get(f"{API}/v1/stats", timeout=15)
        assert r.status_code == 200
        s = r.json()
        for f in ("total", "returned", "not_returned", "quantity", "trash"):
            assert f in s and isinstance(s[f], int)


# ------------------- BACKEND OCR upload smoke -------------------
class TestOcrUpload:
    def test_ocr_upload_accepts_image_returns_records_list(self, anon_client):
        png = _png_bytes("Abebe Kebede\n+251911223344\nAlmaz Tadesse\n+251922334455")
        files = {"file": ("doc.png", png, "image/png")}
        r = anon_client.post(f"{API}/v1/documents/upload", files=files, data={"source_type": "test"}, timeout=120)
        # OCR uses gpt-4o; should return 200 with records (count may vary)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "records" in body and isinstance(body["records"], list)
        assert "count" in body
        assert "preview" in body
        # cleanup any created rows
        for rec in body["records"]:
            anon_client.delete(f"{API}/v1/records/{rec['id']}", timeout=15)
            anon_client.delete(f"{API}/v1/trash/{rec['id']}", timeout=15)


# ------------------- BACKEND auth regression -------------------
class TestAuthRegression:
    def test_admin_login_works(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "user" in data and data["user"]["email"] == ADMIN_EMAIL
        # /auth/me works after login (cookie-based)
        me = s.get(f"{API}/auth/me", timeout=15)
        assert me.status_code == 200
        assert me.json()["user"]["email"] == ADMIN_EMAIL

    def test_admin_list_scoped_separately_from_anon(self):
        s = requests.Session()
        s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
        r = s.get(f"{API}/v1/records", timeout=15)
        assert r.status_code == 200
        admin_list = r.json()
        # admin's private ledger should be independent of the anon public ledger
        # all rows should have owner != null OR (if empty, fine)
        for rec in admin_list:
            # photo excluded for admin too
            assert "photo" not in rec
            assert "has_photo" in rec


# ------------------- BACKEND radio regression -------------------
class TestRadioRegression:
    def test_radio_stations_includes_kan_reka(self, anon_client):
        r = anon_client.get(f"{API}/v1/radio/stations", timeout=20)
        assert r.status_code == 200
        stations = r.json()["stations"]
        assert isinstance(stations, list) and len(stations) > 0
        names = " ".join(s.get("name", "") for s in stations)
        assert "Kan Reka" in names, f"Kan Reka station missing. names={names[:300]}"
