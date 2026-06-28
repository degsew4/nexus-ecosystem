"""Backend regression for iteration 3:
auth (register/login/me/logout) + owner scoping + OCR phone extraction +
photo upload + search + soft-delete/trash + stats + radio.
"""
import io
import os
import time
import uuid

import pytest
import requests
from PIL import Image, ImageDraw, ImageFont

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get(
    "REACT_APP_BACKEND_URL"
) else "https://text-extraction-hub.preview.emergentagent.com"
API = f"{BASE_URL}/api"
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@ayine.app")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin123")


# ---------------- fixtures ----------------
@pytest.fixture(scope="module")
def ledger_png_with_phones() -> bytes:
    img = Image.new("RGB", (1000, 540), "white")
    d = ImageDraw.Draw(img)
    try:
        big = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
        sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)
    except Exception:
        big = sm = ImageFont.load_default()
    d.text((30, 15), "Name List with Phone", fill="black", font=big)
    d.text((30, 60), "Name           Phone          Returned  Qty  Claim", fill="black", font=sm)
    rows = [
        ("Abel Tesfaye",   "+251911223344", "YES", "2", "book"),
        ("Hanna Mekonnen", "0922334455",    "NO",  "1", "pen"),
        ("Yonas Alemu",    "+251933445566", "YES", "3", "notebook"),
    ]
    y = 110
    for name, phone, ret, qty, claim in rows:
        d.text((30, y), name, fill="black", font=sm)
        d.text((280, y), phone, fill="black", font=sm)
        d.text((520, y), ret, fill="black", font=sm)
        d.text((660, y), qty, fill="black", font=sm)
        d.text((740, y), claim, fill="black", font=sm)
        y += 60
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login",
               json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    body = r.json()
    # Bearer fallback in case cookies are stripped through proxy
    token = body.get("access_token")
    if token:
        s.headers.update({"Authorization": f"Bearer {token}"})
    return s


@pytest.fixture(scope="module")
def new_user_session():
    s = requests.Session()
    email = f"TEST_{uuid.uuid4().hex[:10]}@example.com"
    r = s.post(f"{API}/auth/register",
               json={"email": email, "password": "secret123", "name": "TEST User"}, timeout=15)
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    token = r.json().get("access_token")
    if token:
        s.headers.update({"Authorization": f"Bearer {token}"})
    s.user_email = email  # type: ignore[attr-defined]
    return s


# ---------------- health ----------------
def test_root_ok():
    r = requests.get(f"{API}/", timeout=10)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------------- AUTH ----------------
def test_register_and_me_round_trip(new_user_session):
    r = new_user_session.get(f"{API}/auth/me", timeout=10)
    assert r.status_code == 200, r.text
    me = r.json().get("user")
    assert me and me["email"].lower() == new_user_session.user_email.lower()
    assert me["role"] == "user"


def test_admin_login_works(admin_session):
    r = admin_session.get(f"{API}/auth/me", timeout=10)
    assert r.status_code == 200
    me = r.json()["user"]
    assert me["email"] == ADMIN_EMAIL
    assert me["role"] == "admin"


def test_wrong_password_returns_401():
    r = requests.post(f"{API}/auth/login",
                      json={"email": ADMIN_EMAIL, "password": "WRONG_PW_NOT_REAL"}, timeout=10)
    assert r.status_code in (401, 429)  # 429 if previous failures locked out
    if r.status_code == 401:
        assert "Invalid" in r.text or "invalid" in r.text


def test_logout_clears_auth():
    s = requests.Session()
    r = s.post(f"{API}/auth/login",
               json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=10)
    if r.status_code == 429:
        pytest.skip("locked out from earlier 401 test")
    assert r.status_code == 200
    token = r.json().get("access_token")
    if token:
        s.headers.update({"Authorization": f"Bearer {token}"})
    assert s.get(f"{API}/auth/me", timeout=10).status_code == 200
    s.post(f"{API}/auth/logout", timeout=10)
    # remove header so cookie+header are both gone
    s.headers.pop("Authorization", None)
    r2 = s.get(f"{API}/auth/me", timeout=10)
    assert r2.status_code == 401


# ---------------- SCOPING ----------------
def test_records_scope_private_vs_public(new_user_session):
    # create record AS user
    payload = {"full_name": "TEST_PRIVATE_USER_REC", "claim": "private", "quantity": 1}
    r = new_user_session.post(f"{API}/v1/records", json=payload, timeout=15)
    assert r.status_code == 200, r.text
    rid = r.json()["id"]

    # anonymous request must NOT see it
    r_anon = requests.get(f"{API}/v1/records", timeout=15)
    assert r_anon.status_code == 200
    anon_names = {x["full_name"] for x in r_anon.json()}
    assert "TEST_PRIVATE_USER_REC" not in anon_names

    # user must see it
    r_user = new_user_session.get(f"{API}/v1/records", timeout=15)
    user_names = {x["full_name"] for x in r_user.json()}
    assert "TEST_PRIVATE_USER_REC" in user_names

    # create anonymous record
    r_anon_post = requests.post(f"{API}/v1/records",
                                json={"full_name": "TEST_PUBLIC_REC", "quantity": 1}, timeout=15)
    assert r_anon_post.status_code == 200
    # user must NOT see anon record
    r_user2 = new_user_session.get(f"{API}/v1/records", timeout=15)
    assert "TEST_PUBLIC_REC" not in {x["full_name"] for x in r_user2.json()}

    # cleanup user record
    new_user_session.delete(f"{API}/v1/records/{rid}", timeout=10)


# ---------------- OCR + phone extraction ----------------
@pytest.fixture(scope="module")
def ocr_uploaded(ledger_png_with_phones):
    files = {"file": ("ledger.png", ledger_png_with_phones, "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=120)
    assert r.status_code == 200, f"{r.status_code} {r.text}"
    return r.json()


def test_ocr_returns_records_with_phone(ocr_uploaded):
    assert ocr_uploaded["count"] >= 2
    fields = ocr_uploaded["records"][0].keys()
    assert {"full_name", "phone", "returned", "quantity", "claim"}.issubset(fields)
    # at least one record carries a phone number captured by OCR
    phones = [r.get("phone", "") for r in ocr_uploaded["records"]]
    assert any(p and any(ch.isdigit() for ch in p) for p in phones), f"no phone parsed: {phones}"


def test_search_filters_by_phone_or_name(ocr_uploaded):
    name_frag = ocr_uploaded["records"][0]["full_name"].split()[0]
    r = requests.get(f"{API}/v1/records", params={"search": name_frag}, timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert len(items) >= 1
    assert all(name_frag.lower() in (it["full_name"].lower() + " " + it.get("phone", "")
                                     + " " + it.get("claim", "")).lower()
               for it in items)


# ---------------- PHOTO upload ----------------
def test_set_photo_returns_thumbnail(ledger_png_with_phones):
    # create a record (anonymous)
    rid = requests.post(f"{API}/v1/records",
                        json={"full_name": "TEST_PHOTO_REC"}, timeout=10).json()["id"]
    files = {"file": ("p.png", ledger_png_with_phones, "image/png")}
    r = requests.post(f"{API}/v1/records/{rid}/photo", files=files, timeout=30)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["photo"].startswith("data:image/")
    # cleanup (soft delete then purge)
    requests.delete(f"{API}/v1/records/{rid}", timeout=10)


# ---------------- TRASH lifecycle ----------------
def test_trash_lifecycle_restore_purge_empty():
    # create a couple
    a = requests.post(f"{API}/v1/records", json={"full_name": "TEST_TRASH_A"}, timeout=10).json()
    b = requests.post(f"{API}/v1/records", json={"full_name": "TEST_TRASH_B"}, timeout=10).json()
    # soft-delete both
    assert requests.delete(f"{API}/v1/records/{a['id']}", timeout=10).status_code == 200
    assert requests.delete(f"{API}/v1/records/{b['id']}", timeout=10).status_code == 200

    # they must no longer appear in main list
    main_ids = {x["id"] for x in requests.get(f"{API}/v1/records", timeout=10).json()}
    assert a["id"] not in main_ids and b["id"] not in main_ids

    # they must appear in trash
    trash_ids = {x["id"] for x in requests.get(f"{API}/v1/trash", timeout=10).json()}
    assert {a["id"], b["id"]}.issubset(trash_ids)

    # restore A
    assert requests.post(f"{API}/v1/trash/{a['id']}/restore", timeout=10).status_code == 200
    assert a["id"] in {x["id"] for x in requests.get(f"{API}/v1/records", timeout=10).json()}

    # purge B permanently
    assert requests.delete(f"{API}/v1/trash/{b['id']}", timeout=10).status_code == 200
    assert b["id"] not in {x["id"] for x in requests.get(f"{API}/v1/trash", timeout=10).json()}

    # soft-delete A again, then empty trash
    requests.delete(f"{API}/v1/records/{a['id']}", timeout=10)
    em = requests.delete(f"{API}/v1/trash", timeout=10)
    assert em.status_code == 200
    assert em.json().get("emptied", 0) >= 1
    assert requests.get(f"{API}/v1/trash", timeout=10).json() == [] or \
        a["id"] not in {x["id"] for x in requests.get(f"{API}/v1/trash", timeout=10).json()}


# ---------------- STATS ----------------
def test_stats_includes_trash_key():
    s = requests.get(f"{API}/v1/stats", timeout=10).json()
    assert set(s.keys()) == {"total", "returned", "not_returned", "quantity", "trash"}
    listing = requests.get(f"{API}/v1/records", timeout=10).json()
    assert s["total"] == len(listing)
    assert s["returned"] == sum(1 for x in listing if x.get("returned"))


# ---------------- RADIO ----------------
def test_radio_stations_have_ethiopia_and_israel():
    r = requests.get(f"{API}/v1/radio/stations", timeout=30)
    assert r.status_code == 200, r.text
    stations = r.json().get("stations", [])
    assert isinstance(stations, list) and len(stations) > 0
    sample = stations[0]
    for key in ("name", "stream", "flag", "country"):
        assert key in sample, f"missing {key}: {sample}"
    countries = {s.get("country", "").lower() for s in stations}
    # must contain at least one ET and one IL station
    assert any("ethiopia" in c for c in countries), f"no ethiopian: {countries}"
    assert any("israel" in c for c in countries), f"no israeli: {countries}"
    # all streams should be https
    assert all(s["stream"].startswith("https://") for s in stations if s.get("stream"))
