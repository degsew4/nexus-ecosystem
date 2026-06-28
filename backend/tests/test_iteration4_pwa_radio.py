"""Iteration 4: PWA installability assets + radio Israel-filter (only Kan Reka)."""
import json
import os

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://text-extraction-hub.preview.emergentagent.com").rstrip("/")


# ---------- Radio: Ethiopia kept, Israel filtered to ONLY Kan Reka ----------
class TestRadioFilter:
    def test_radio_returns_eth_plus_only_kan_reka(self):
        r = requests.get(f"{BASE_URL}/api/v1/radio/stations", timeout=15)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "stations" in body
        stations = body["stations"]
        assert isinstance(stations, list) and len(stations) >= 2

        eth = [s for s in stations if s.get("country") == "Ethiopia" or s.get("flag") == "🇪🇹"]
        isr = [s for s in stations if s.get("country") == "Israel" or s.get("flag") == "🇮🇱"]

        assert len(eth) >= 1, f"expected >=1 Ethiopian station, got {len(eth)}"
        # CRITICAL: exactly ONE Israeli station, and it must be Kan Reka
        assert len(isr) == 1, f"expected exactly 1 Israeli station, got {len(isr)}: {[s.get('name') for s in isr]}"

        name = isr[0]["name"]
        lower = name.lower()
        # name should contain either 'kan reka' or 'רק'
        assert ("kan reka" in lower) or ("רק" in name), f"Israeli station is not Kan Reka: {name}"

        # other countries must not appear
        others = [s for s in stations if s.get("country") not in ("Ethiopia", "Israel")]
        assert others == [], f"unexpected countries present: {[s.get('country') for s in others]}"

    def test_radio_streams_are_https(self):
        r = requests.get(f"{BASE_URL}/api/v1/radio/stations", timeout=15)
        stations = r.json()["stations"]
        for s in stations:
            assert s["stream"].startswith("https://"), f"non-https stream: {s['stream']}"

    def test_kan_reka_has_id_and_streamtheworld_url(self):
        r = requests.get(f"{BASE_URL}/api/v1/radio/stations", timeout=15)
        stations = r.json()["stations"]
        kan = [s for s in stations if s.get("country") == "Israel"][0]
        assert kan["id"] == "kan-reka"
        assert "streamtheworld" in kan["stream"].lower() or "kan_reka" in kan["stream"].lower()


# ---------- PWA assets ----------
class TestPWAAssets:
    def test_manifest_json(self):
        r = requests.get(f"{BASE_URL}/manifest.json", timeout=10)
        assert r.status_code == 200
        m = json.loads(r.text)
        assert "name" in m and m["name"]
        assert m.get("display") == "standalone"
        assert m.get("start_url")
        icons = m.get("icons", [])
        sizes = {i.get("sizes") for i in icons}
        assert "192x192" in sizes and "512x512" in sizes

    def test_service_worker(self):
        r = requests.get(f"{BASE_URL}/sw.js", timeout=10)
        assert r.status_code == 200
        assert "javascript" in r.headers.get("content-type", "").lower()
        assert "serviceWorker" in r.text or "self.addEventListener" in r.text

    @pytest.mark.parametrize("path", ["/icon-192.png", "/icon-512.png", "/icon-180.png"])
    def test_icons(self, path):
        r = requests.get(f"{BASE_URL}{path}", timeout=10)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/")
        assert len(r.content) > 100

    def test_index_html_references_pwa(self):
        r = requests.get(f"{BASE_URL}/", timeout=10)
        assert r.status_code == 200
        html = r.text
        assert 'rel="manifest"' in html
        assert "manifest.json" in html
        assert "apple-touch-icon" in html


# ---------- Regression smoke ----------
class TestRegressionSmoke:
    def test_api_root_alive(self):
        r = requests.get(f"{BASE_URL}/api/", timeout=10)
        assert r.status_code == 200

    def test_records_endpoint_alive(self):
        r = requests.get(f"{BASE_URL}/api/v1/records", timeout=10)
        # Either lists records or 200/401 — must not 500
        assert r.status_code in (200, 401), r.text
