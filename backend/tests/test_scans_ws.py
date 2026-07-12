"""
Backend tests for FINAL iteration - Scans list/detail endpoints + WebSocket broadcasts.
Endpoints:
  GET /api/scans -> recent scan metas (no results field)
  GET /api/scans/{id} -> full scan doc with results
  WS  /api/ws -> broadcasts quotes/new_signals/scan_done events
"""
import os
import json
import asyncio
import pytest
import requests
import websockets

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://market-pulse-pro-50.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
WS_URL = BASE_URL.replace("http://", "ws://").replace("https://", "wss://") + "/api/ws"

TIMEOUT = 90


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


class TestScansListDetail:
    def test_list_scans_returns_metas_without_results(self, client):
        # Ensure at least one scan exists
        client.post(f"{API}/scan", timeout=180)
        r = client.get(f"{API}/scans", timeout=TIMEOUT)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 1
        # metas must NOT include heavy results array
        for meta in data:
            assert "results" not in meta, f"list should exclude results, got: {meta.keys()}"
            for k in ("id", "scan_type", "scanned", "new_signals", "created_at"):
                assert k in meta, f"missing key {k}"
        # sorted desc by created_at
        times = [m["created_at"] for m in data]
        assert times == sorted(times, reverse=True), f"scans not sorted desc: {times}"

    def test_get_scan_by_id_full_doc(self, client):
        metas = client.get(f"{API}/scans", timeout=TIMEOUT).json()
        assert metas, "no scans available"
        scan_id = metas[0]["id"]
        r = client.get(f"{API}/scans/{scan_id}", timeout=TIMEOUT)
        assert r.status_code == 200
        doc = r.json()
        assert doc["id"] == scan_id
        assert "results" in doc and isinstance(doc["results"], list)
        assert len(doc["results"]) > 0
        # per-result required fields for report table
        req = ("ticker", "score", "price", "gap_pct", "vol_ratio", "rsi", "atr_pct", "above_vwap")
        for r0 in doc["results"]:
            for k in req:
                assert k in r0, f"missing result key {k}"

    def test_get_scan_invalid_id_404(self, client):
        r = client.get(f"{API}/scans/no-such-scan-id-xyz", timeout=TIMEOUT)
        assert r.status_code == 404


# ---------- WebSocket tests ----------
class TestWebSocket:
    def test_ws_connect_and_scan_done_broadcast(self):
        """Connect WS, trigger POST /api/scan, expect scan_done event."""
        async def _run():
            async with websockets.connect(WS_URL, open_timeout=15, close_timeout=5) as ws:
                # Kick off a scan (blocking HTTP in another thread)
                loop = asyncio.get_event_loop()
                scan_task = loop.run_in_executor(
                    None, lambda: requests.post(f"{API}/scan", timeout=180)
                )
                got_scan_done = False
                got_new_signals_maybe = False
                # Wait up to 180s reading messages until scan_done
                deadline = 180
                try:
                    while deadline > 0:
                        raw = await asyncio.wait_for(ws.recv(), timeout=deadline)
                        deadline -= 1  # rough - we don't need precise
                        msg = json.loads(raw)
                        if msg.get("type") == "scan_done":
                            got_scan_done = True
                            data = msg.get("data") or {}
                            assert "scanned" in data
                            assert "scan_type" in data
                            break
                        if msg.get("type") == "new_signals":
                            got_new_signals_maybe = True
                            assert isinstance(msg.get("data"), list)
                        # ignore quotes events during wait
                except asyncio.TimeoutError:
                    pass
                # Ensure HTTP scan finished
                res = await scan_task
                assert res.status_code == 200, res.text
                assert got_scan_done, "did not receive scan_done broadcast"
                return got_new_signals_maybe

        asyncio.get_event_loop().run_until_complete(_run()) if False else asyncio.run(_run())

    def test_ws_quotes_event_within_65s(self):
        """quotes_broadcaster loops every 60s while any clients are connected."""
        async def _run():
            async with websockets.connect(WS_URL, open_timeout=15, close_timeout=5) as ws:
                got = False
                try:
                    while True:
                        raw = await asyncio.wait_for(ws.recv(), timeout=70)
                        msg = json.loads(raw)
                        if msg.get("type") == "quotes":
                            data = msg.get("data")
                            assert isinstance(data, list) and len(data) > 0
                            sample = data[0]
                            assert "ticker" in sample and "price" in sample
                            got = True
                            break
                except asyncio.TimeoutError:
                    pass
                assert got, "no quotes event received within ~70s"

        asyncio.run(_run())
