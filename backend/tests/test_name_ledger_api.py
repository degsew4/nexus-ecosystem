"""Backend regression tests for the Amharic name-ledger OCR API."""
import io
import os
import time

import pytest
import requests
from PIL import Image, ImageDraw, ImageFont

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get(
    "REACT_APP_BACKEND_URL"
) else "https://text-extraction-hub.preview.emergentagent.com"
API = f"{BASE_URL}/api"


# ---------- Fixtures ----------

@pytest.fixture(scope="module")
def names_image_bytes() -> bytes:
    """Synthesize a PNG with a small ledger of 4 names + YES/NO + quantity."""
    img = Image.new("RGB", (900, 520), "white")
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
        small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)
    except Exception:
        font = ImageFont.load_default()
        small = font
    d.text((30, 20), "Name List / Ledger", fill="black", font=font)
    d.text((30, 70), "Name           Returned   Qty   Claim", fill="black", font=small)
    rows = [
        ("Abebe Kebede", "YES", "2", "book"),
        ("Almaz Tesfa",  "NO",  "1", "pen"),
        ("Daniel Mola",  "YES", "3", "notebook"),
        ("Sara Bekele",  "NO",  "1", "ruler"),
    ]
    y = 120
    for name, ret, qty, claim in rows:
        d.text((30, y), name, fill="black", font=small)
        d.text((300, y), ret, fill="black", font=small)
        d.text((480, y), qty, fill="black", font=small)
        d.text((580, y), claim, fill="black", font=small)
        y += 60
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def uploaded_records(names_image_bytes):
    """Upload once, share results across tests."""
    files = {"file": ("ledger.png", names_image_bytes, "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=120)
    assert r.status_code == 200, f"Upload failed: {r.status_code} {r.text}"
    return r.json()


@pytest.fixture
def created_ids():
    ids = []
    yield ids
    for rid in ids:
        try:
            requests.delete(f"{API}/v1/records/{rid}", timeout=10)
        except Exception:
            pass


# ---------- Health ----------

def test_root_ok():
    r = requests.get(f"{API}/", timeout=10)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- Upload validation ----------

def test_upload_empty_file_returns_400():
    files = {"file": ("empty.png", b"", "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=30)
    assert r.status_code == 400, r.text


def test_upload_non_image_returns_415():
    files = {"file": ("notes.txt", b"hello world plain text", "text/plain")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=30)
    assert r.status_code == 415, r.text


# ---------- Upload happy path (uses module fixture) ----------

def test_upload_returns_structured_records(uploaded_records):
    data = uploaded_records
    assert set(["raw_text", "count", "records", "preview"]).issubset(data.keys())
    assert isinstance(data["records"], list)
    assert data["count"] == len(data["records"])
    assert data["count"] >= 3, f"Expected at least 3 records, got {data['count']}"
    assert data["preview"].startswith("data:image/")
    for rec in data["records"]:
        assert "full_name" in rec and isinstance(rec["full_name"], str) and rec["full_name"].strip()
        assert isinstance(rec["returned"], bool)
        assert isinstance(rec["quantity"], int)
        assert isinstance(rec["claim"], str)
        assert "id" in rec


def test_records_persisted_after_upload(uploaded_records):
    names = {r["full_name"] for r in uploaded_records["records"]}
    r = requests.get(f"{API}/v1/records", timeout=15)
    assert r.status_code == 200
    all_recs = r.json()
    all_names = {x["full_name"] for x in all_recs}
    # at least one name from upload must exist in the GET list
    assert names & all_names, f"None of {names} found in listing"


# ---------- List + Search ----------

def test_list_records_sorted_newest_first(uploaded_records):
    r = requests.get(f"{API}/v1/records", timeout=15)
    assert r.status_code == 200
    items = r.json()
    if len(items) >= 2:
        # created_at is iso string - sorted desc
        assert items[0]["created_at"] >= items[1]["created_at"]


def test_list_records_search_filter(uploaded_records):
    # pick a name fragment from upload
    sample_name = uploaded_records["records"][0]["full_name"]
    q = sample_name.split()[0] if sample_name.split() else sample_name
    r = requests.get(f"{API}/v1/records", params={"search": q}, timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert len(items) >= 1
    assert all(q.lower() in it["full_name"].lower() for it in items)


# ---------- Manual CRUD ----------

def test_create_blank_record(created_ids):
    payload = {"full_name": "TEST_Blank User", "returned": False, "claim": "", "quantity": 1, "source": "manual"}
    r = requests.post(f"{API}/v1/records", json=payload, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["full_name"] == payload["full_name"]
    assert data["returned"] is False
    assert data["quantity"] == 1
    assert "id" in data
    created_ids.append(data["id"])

    # verify GET via list
    g = requests.get(f"{API}/v1/records", params={"search": "TEST_Blank"}, timeout=10).json()
    assert any(it["id"] == data["id"] for it in g)


def test_patch_record_amharic_claim(created_ids):
    # create
    r = requests.post(
        f"{API}/v1/records",
        json={"full_name": "TEST_Patch User", "quantity": 1},
        timeout=15,
    )
    rid = r.json()["id"]
    created_ids.append(rid)

    amharic_claim = "ይገባኛል መጽሐፍ"  # Amharic text
    patch = {"full_name": "TEST_Patch Updated", "returned": True, "claim": amharic_claim, "quantity": 5}
    pr = requests.patch(f"{API}/v1/records/{rid}", json=patch, timeout=15)
    assert pr.status_code == 200, pr.text
    body = pr.json()
    assert body["full_name"] == "TEST_Patch Updated"
    assert body["returned"] is True
    assert body["claim"] == amharic_claim
    assert body["quantity"] == 5

    # verify via list search
    listing = requests.get(f"{API}/v1/records", params={"search": "TEST_Patch Updated"}, timeout=10).json()
    match = next((x for x in listing if x["id"] == rid), None)
    assert match is not None
    assert match["claim"] == amharic_claim
    assert match["returned"] is True
    assert match["quantity"] == 5


def test_patch_unknown_id_returns_404():
    r = requests.patch(f"{API}/v1/records/does-not-exist-id-xyz", json={"returned": True}, timeout=10)
    assert r.status_code == 404


def test_delete_record(created_ids):
    r = requests.post(f"{API}/v1/records", json={"full_name": "TEST_Delete Me"}, timeout=15)
    rid = r.json()["id"]
    dr = requests.delete(f"{API}/v1/records/{rid}", timeout=10)
    assert dr.status_code == 200
    assert dr.json().get("deleted") is True
    # verify gone — patching it should give 404
    pr = requests.patch(f"{API}/v1/records/{rid}", json={"returned": True}, timeout=10)
    assert pr.status_code == 404


def test_delete_unknown_id_returns_404():
    r = requests.delete(f"{API}/v1/records/no-such-id-xyz", timeout=10)
    assert r.status_code == 404


# ---------- Stats consistency ----------

def test_stats_match_listing():
    listing = requests.get(f"{API}/v1/records", timeout=15).json()
    stats = requests.get(f"{API}/v1/stats", timeout=15).json()
    assert set(stats.keys()) == {"total", "returned", "not_returned", "quantity"}
    assert stats["total"] == len(listing)
    assert stats["returned"] == sum(1 for x in listing if x.get("returned"))
    assert stats["not_returned"] == sum(1 for x in listing if not x.get("returned"))
    assert stats["quantity"] == sum(int(x.get("quantity", 0)) for x in listing)
