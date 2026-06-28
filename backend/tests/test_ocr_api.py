"""Backend API tests for the Lumen OCR app."""
import io
import os
import time

import pytest
import requests
from PIL import Image, ImageDraw, ImageFont
import fitz  # PyMuPDF

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

# Allow long-running OCR (vision LLM)
TIMEOUT = 120


def _make_text_png(text="Hello OCR World\nLine Two: 12345", size=(800, 400)) -> bytes:
    img = Image.new("RGB", size, "white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 48)
    except Exception:
        font = ImageFont.load_default()
    # Add a faint border + small rectangle so it's not "uniform-variance"
    draw.rectangle([10, 10, size[0] - 10, size[1] - 10], outline="black", width=3)
    draw.rectangle([30, 30, 120, 120], fill="#dddddd", outline="black")
    draw.multiline_text((40, 160), text, fill="black", font=font, spacing=8)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_text_pdf(text="Invoice #4242\nTotal: $199.00\nThank you for your business") -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 100), text, fontsize=18)
    page.insert_text((72, 200), "Page Line Two: alpha bravo charlie", fontsize=14)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


@pytest.fixture(scope="session")
def session():
    return requests.Session()


@pytest.fixture(scope="session")
def created_ids():
    return []


# --- Health -----------------------------------------------------------------
def test_root(session):
    r = session.get(f"{API}/", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert data.get("status") == "ok"


# --- Validation errors ------------------------------------------------------
def test_unsupported_file_type_returns_415(session):
    files = {"file": ("notes.txt", b"hello there", "text/plain")}
    r = session.post(f"{API}/ocr", files=files, timeout=30)
    assert r.status_code == 415, r.text


def test_empty_file_returns_400(session):
    files = {"file": ("empty.png", b"", "image/png")}
    r = session.post(f"{API}/ocr", files=files, timeout=30)
    assert r.status_code == 400, r.text


# --- OCR happy path: image --------------------------------------------------
def test_ocr_image_success(session, created_ids):
    png = _make_text_png("TEST OCR\nInvoice 9911\nTotal 250 USD")
    files = {"file": ("TEST_invoice.png", png, "image/png")}
    r = session.post(f"{API}/ocr", files=files, timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["status"] == "completed"
    assert data["file_type"] == "image"
    assert isinstance(data["full_text"], str) and len(data["full_text"]) > 0
    assert 0 <= data["confidence"] <= 100
    assert data["char_count"] > 0
    assert data["word_count"] > 0
    assert data["preview"].startswith("data:image/")
    assert data["processing_ms"] > 0
    assert "id" in data and len(data["id"]) > 0
    created_ids.append(data["id"])


# --- OCR happy path: PDF ----------------------------------------------------
def test_ocr_pdf_success(session, created_ids):
    pdf = _make_text_pdf("TEST_PDF Document\nAlpha Bravo Charlie 777")
    files = {"file": ("TEST_doc.pdf", pdf, "application/pdf")}
    r = session.post(f"{API}/ocr", files=files, timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["status"] == "completed"
    assert data["file_type"] == "pdf"
    assert data["page_count"] >= 1
    assert isinstance(data["pages"], list) and len(data["pages"]) >= 1
    assert data["pages"][0]["page"] == 1
    created_ids.append(data["id"])


# --- Documents list / detail / search --------------------------------------
def test_list_documents_is_summary(session, created_ids):
    assert created_ids, "Need at least one created doc"
    r = session.get(f"{API}/documents", timeout=30)
    assert r.status_code == 200
    docs = r.json()
    assert isinstance(docs, list) and len(docs) >= 1
    sample = docs[0]
    # Summary should NOT include heavy fields
    assert "preview" not in sample
    assert "full_text" not in sample
    assert "pages" not in sample
    assert {"id", "filename", "confidence", "char_count", "word_count"}.issubset(sample.keys())


def test_documents_search_filters(session, created_ids):
    r = session.get(f"{API}/documents", params={"search": "TEST_invoice"}, timeout=30)
    assert r.status_code == 200
    docs = r.json()
    assert any("TEST_invoice" in d["filename"] for d in docs), docs


def test_get_document_detail(session, created_ids):
    doc_id = created_ids[0]
    r = session.get(f"{API}/documents/{doc_id}", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert data["id"] == doc_id
    assert "preview" in data
    assert "pages" in data
    assert "full_text" in data


def test_get_document_404(session):
    r = session.get(f"{API}/documents/nonexistent-doc-id-xyz", timeout=30)
    assert r.status_code == 404


# --- Stats ------------------------------------------------------------------
def test_stats(session, created_ids):
    r = session.get(f"{API}/stats", timeout=30)
    assert r.status_code == 200
    data = r.json()
    for key in ["total_documents", "total_chars", "total_words", "avg_confidence",
                "success_rate", "recent", "activity"]:
        assert key in data, f"missing {key} in stats"
    assert isinstance(data["recent"], list)
    assert isinstance(data["activity"], list)
    assert data["total_documents"] >= len(created_ids)


# --- Delete + 404 -----------------------------------------------------------
def test_delete_document_and_404(session, created_ids):
    # delete the last one
    doc_id = created_ids[-1]
    r = session.delete(f"{API}/documents/{doc_id}", timeout=30)
    assert r.status_code == 200
    body = r.json()
    assert body.get("deleted") is True
    # GET should now be 404
    r2 = session.get(f"{API}/documents/{doc_id}", timeout=30)
    assert r2.status_code == 404
    # Delete again -> 404
    r3 = session.delete(f"{API}/documents/{doc_id}", timeout=30)
    assert r3.status_code == 404


# --- Cleanup ----------------------------------------------------------------
def test_cleanup_remaining(session, created_ids):
    # Best-effort cleanup of any docs we created
    for doc_id in list(created_ids):
        try:
            session.delete(f"{API}/documents/{doc_id}", timeout=30)
        except Exception:
            pass
