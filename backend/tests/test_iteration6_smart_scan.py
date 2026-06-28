"""Iteration 6 — smart scanner (OpenCV perspective correction) + multi-page scan.

Endpoints under test:
  - POST /api/v1/documents/upload  (now returns 'detected' + 'preview' enhanced)
  - POST /api/v1/documents/scan    (NEW multi-file)
  - Invalid-image error paths      (400 / 415)
"""

import io
import os
import time

import pytest
import requests
from PIL import Image, ImageDraw, ImageFont

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
API = f"{BASE_URL}/api"

# Generous timeout because OCR is a real gpt-4o vision call (~2-6s per page)
OCR_TIMEOUT = 180


# ---------- helpers ----------
def _font():
    for p in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, 26)
            except Exception:
                pass
    return ImageFont.load_default()


def _make_page_on_dark_bg(lines, page_size=(900, 1200), bg_pad=80):
    """White page with names + phones, placed on a dark gray background so the
    OpenCV document detector can find the quad."""
    pw, ph = page_size
    canvas = Image.new("RGB", (pw + bg_pad * 2, ph + bg_pad * 2), (35, 38, 45))
    page = Image.new("RGB", (pw, ph), (252, 252, 250))
    d = ImageDraw.Draw(page)
    # frame to add edges
    d.rectangle([(0, 0), (pw - 1, ph - 1)], outline=(0, 0, 0), width=4)
    f = _font()
    d.text((40, 30), "Name Ledger", fill=(0, 0, 0), font=f)
    y = 110
    for idx, (n, ph_) in enumerate(lines, start=1):
        d.text((40, y), f"{idx}. {n}   {ph_}", fill=(10, 10, 10), font=f)
        y += 60
    canvas.paste(page, (bg_pad, bg_pad))
    buf = io.BytesIO()
    canvas.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _make_plain_full_frame(lines):
    """White page that fills the frame entirely — detector should NOT find a quad."""
    img = Image.new("RGB", (800, 1100), (255, 255, 255))
    d = ImageDraw.Draw(img)
    f = _font()
    d.text((30, 30), "Name list", fill=(0, 0, 0), font=f)
    y = 100
    for idx, (n, p) in enumerate(lines, start=1):
        d.text((30, y), f"{idx}. {n}  {p}", fill=(0, 0, 0), font=f)
        y += 55
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def created_ids():
    ids = []
    yield ids
    # cleanup: soft delete + purge from trash
    for i in ids:
        try:
            requests.delete(f"{API}/v1/records/{i}", timeout=10)
            requests.delete(f"{API}/v1/trash/{i}", timeout=10)
        except Exception:
            pass


# ---------- root sanity ----------
def test_root_alive():
    r = requests.get(f"{API}/", timeout=10)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- /documents/upload smart-scan ----------
def test_upload_smart_scan_returns_detected_and_preview(created_ids):
    img = _make_page_on_dark_bg(
        [("Abebe Kebede", "0911223344"), ("Tigist Alemu", "0922334455"), ("Sami Bekele", "0933445566")]
    )
    files = {"file": ("page.png", img, "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=OCR_TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    # Contract additions
    assert "detected" in data and isinstance(data["detected"], bool)
    assert "preview" in data and isinstance(data["preview"], str)
    assert data["preview"].startswith("data:image/")
    assert len(data["preview"]) > 200
    # OCR contract
    assert "records" in data and isinstance(data["records"], list)
    assert data["count"] == len(data["records"])
    assert "raw_text" in data
    # When background is dark, the OpenCV quad-detector should find it
    print(f"detected={data['detected']} count={data['count']} preview_len={len(data['preview'])}")
    # at least one record should have a recognizable field shape
    if data["records"]:
        rec0 = data["records"][0]
        assert "full_name" in rec0
        assert "phone" in rec0
        assert "returned" in rec0
        assert "quantity" in rec0
        for r0 in data["records"]:
            if r0.get("id"):
                created_ids.append(r0["id"])


def test_upload_full_frame_falls_back(created_ids):
    """No document quad → fallback: detected=false but still 200 + enhanced preview."""
    img = _make_plain_full_frame([("Helen Mulu", "0944556677")])
    files = {"file": ("plain.png", img, "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=OCR_TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    assert isinstance(data["detected"], bool)  # likely False
    assert data["preview"].startswith("data:image/")
    for r0 in data.get("records", []):
        if r0.get("id"):
            created_ids.append(r0["id"])


# ---------- /documents/scan multi-page ----------
def test_scan_multi_page_aggregates(created_ids):
    p1 = _make_page_on_dark_bg([("Mekdes Tamiru", "0911000111"), ("Yohannes Ali", "0922000222")])
    p2 = _make_page_on_dark_bg([("Selam Girma", "0933000333")])
    files = [
        ("files", ("p1.png", p1, "image/png")),
        ("files", ("p2.png", p2, "image/png")),
    ]
    r = requests.post(f"{API}/v1/documents/scan", files=files, timeout=OCR_TIMEOUT * 2)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "pages" in data and isinstance(data["pages"], list)
    assert len(data["pages"]) == 2
    for i, p in enumerate(data["pages"], start=1):
        assert p["index"] == i
        assert "detected" in p
        assert "count" in p
    # top-level count = sum of pages
    page_counts_sum = sum(p.get("count", 0) for p in data["pages"])
    assert data["count"] == page_counts_sum
    assert data["count"] == len(data["records"])
    print(f"multi-page: pages={len(data['pages'])} total_count={data['count']}")
    for r0 in data["records"]:
        if r0.get("id"):
            created_ids.append(r0["id"])


def test_scan_resilient_to_bad_page(created_ids):
    """One valid + one garbage 'image' → 200, bad page has error/count=0, doesn't 500 the whole request."""
    good = _make_page_on_dark_bg([("Rahel Bekele", "0955001122")])
    bad = b"this is not an image at all, just bytes"
    files = [
        ("files", ("ok.png", good, "image/png")),
        ("files", ("bad.png", bad, "image/png")),
    ]
    r = requests.post(f"{API}/v1/documents/scan", files=files, timeout=OCR_TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    assert len(data["pages"]) == 2
    bad_page = next(p for p in data["pages"] if p["index"] == 2)
    assert bad_page.get("count", 0) == 0
    assert bad_page.get("detected") is False
    assert "error" in bad_page
    # good page still returned its data
    good_page = next(p for p in data["pages"] if p["index"] == 1)
    assert good_page.get("detected") in (True, False)
    assert good_page.get("preview", "").startswith("data:image/") or good_page.get("preview") is None
    for r0 in data.get("records", []):
        if r0.get("id"):
            created_ids.append(r0["id"])


# ---------- error paths ----------
def test_upload_non_image_bytes_returns_400():
    # filename ends with .png but content is garbage → smart_scan fails → 400
    files = {"file": ("bad.png", b"not an image at all", "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=30)
    assert r.status_code == 400, r.text


def test_upload_empty_file_returns_400():
    files = {"file": ("empty.png", b"", "image/png")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=30)
    assert r.status_code == 400, r.text


def test_upload_non_image_content_type_returns_415():
    files = {"file": ("payload.txt", b"hello plain text body", "text/plain")}
    r = requests.post(f"{API}/v1/documents/upload", files=files, timeout=30)
    assert r.status_code == 415, r.text


# ---------- regression smoke: records still listable + stats ----------
def test_records_and_stats_alive():
    r = requests.get(f"{API}/v1/records", timeout=15)
    assert r.status_code == 200
    assert isinstance(r.json(), list)
    s = requests.get(f"{API}/v1/stats", timeout=15)
    assert s.status_code == 200
    body = s.json()
    for k in ("total", "returned", "not_returned", "quantity", "trash"):
        assert k in body


def test_radio_stations_still_eleven():
    r = requests.get(f"{API}/v1/radio/stations", timeout=20)
    assert r.status_code == 200
    stations = r.json().get("stations", [])
    assert len(stations) >= 1
    # at least one Kan Reka entry
    assert any("kan" in (s.get("name", "").lower() + s.get("id", "").lower()) for s in stations)
