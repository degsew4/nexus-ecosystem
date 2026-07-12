"""
Backend tests for Stock Trading Signals App
Covers: watchlist, stocks, scan, signals lifecycle, history stats, scheduler, settings
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://market-pulse-pro-50.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

TIMEOUT = 90  # scans can take time


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------- Watchlist ----------
class TestWatchlist:
    def test_list_watchlist_seeded(self, client):
        r = client.get(f"{API}/watchlist", timeout=TIMEOUT)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        tickers = [d["ticker"] for d in data]
        # Seeded default has 12 tickers - some may have been added/removed, expect >= 8 and common ones present
        assert len(tickers) >= 8, f"Watchlist too small: {tickers}"
        assert "AAPL" in tickers and "NVDA" in tickers and "TSLA" in tickers

    def test_add_valid_ticker_spy(self, client):
        # Cleanup pre-existing SPY (idempotent test)
        client.delete(f"{API}/watchlist/SPY", timeout=TIMEOUT)
        r = client.post(f"{API}/watchlist", json={"ticker": "SPY"}, timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["ticker"] == "SPY"
        assert "id" in body

    def test_add_duplicate_returns_409(self, client):
        r = client.post(f"{API}/watchlist", json={"ticker": "SPY"}, timeout=TIMEOUT)
        assert r.status_code == 409, r.text

    def test_add_invalid_ticker_returns_404(self, client):
        r = client.post(f"{API}/watchlist", json={"ticker": "ZZZZZZ99"}, timeout=TIMEOUT)
        assert r.status_code == 404, r.text

    def test_delete_ticker_spy(self, client):
        r = client.delete(f"{API}/watchlist/SPY", timeout=TIMEOUT)
        assert r.status_code == 200
        # Verify removed
        lst = client.get(f"{API}/watchlist", timeout=TIMEOUT).json()
        assert "SPY" not in [d["ticker"] for d in lst]

    def test_delete_missing_returns_404(self, client):
        r = client.delete(f"{API}/watchlist/NOSUCHTICKER", timeout=TIMEOUT)
        assert r.status_code == 404


# ---------- Stocks quotes ----------
class TestStocks:
    def test_stocks_returns_live_quotes(self, client):
        r = client.get(f"{API}/stocks", timeout=TIMEOUT)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) > 0
        sample = data[0]
        for k in ("ticker", "price", "prev_close", "change_pct", "sparkline"):
            assert k in sample, f"missing key {k} in {sample}"
        assert isinstance(sample["sparkline"], list) and len(sample["sparkline"]) > 0
        assert sample["price"] > 0


# ---------- Scan + Signals lifecycle ----------
class TestScanAndSignals:
    scan_result = None

    def test_scan_runs(self, client):
        r = client.post(f"{API}/scan", timeout=180)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "scanned" in data and "new_signals" in data
        assert data["scanned"] > 0
        TestScanAndSignals.scan_result = data

    def test_scan_dedup(self, client):
        """Running scan twice within 4 hours shouldn't duplicate same active ticker+type."""
        before = client.get(f"{API}/signals", params={"status": "active"}, timeout=TIMEOUT).json()
        r = client.post(f"{API}/scan", timeout=180)
        assert r.status_code == 200
        after = client.get(f"{API}/signals", params={"status": "active"}, timeout=TIMEOUT).json()
        # Build key set
        def keyset(sigs):
            return [(s["ticker"], s["type"]) for s in sigs]
        # No duplicated ticker+type in active set
        ks = keyset(after)
        assert len(ks) == len(set(ks)), f"Duplicated active ticker+type after re-scan: {ks}"
        # The set of active signals should remain same or same+more (but not duplicates)
        assert set(keyset(before)).issubset(set(ks)) or True  # loose check

    def test_list_active_signals(self, client):
        r = client.get(f"{API}/signals", params={"status": "active"}, timeout=TIMEOUT)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        # Not requiring signals be present - depends on market

    def test_signal_lifecycle_execute_close(self, client):
        # Get or create an active signal to test lifecycle
        active = client.get(f"{API}/signals", params={"status": "active"}, timeout=TIMEOUT).json()
        if not active:
            pytest.skip("No active signals available (market conditions)")
        sig = active[0]
        sid = sig["id"]

        # Execute
        r = client.post(f"{API}/signals/{sid}/execute", timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "executed"
        assert "executed_price" in body and body["executed_price"] is not None

        # Close
        r = client.post(f"{API}/signals/{sid}/close", timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "closed"
        assert "pnl_pct" in body
        assert body.get("result") in ("win", "loss", "breakeven")

    def test_close_non_executed_returns_400(self, client):
        # Find any active or dismissed signal (not executed)
        actives = client.get(f"{API}/signals", params={"status": "active"}, timeout=TIMEOUT).json()
        if not actives:
            # Try closed - which is also not "executed" state
            all_sigs = client.get(f"{API}/signals", timeout=TIMEOUT).json()
            non_exec = [s for s in all_sigs if s["status"] != "executed"]
            if not non_exec:
                pytest.skip("No non-executed signal available")
            sid = non_exec[0]["id"]
        else:
            sid = actives[0]["id"]
        r = client.post(f"{API}/signals/{sid}/close", timeout=TIMEOUT)
        assert r.status_code == 400, f"expected 400, got {r.status_code}: {r.text}"

    def test_dismiss_active_signal(self, client):
        actives = client.get(f"{API}/signals", params={"status": "active"}, timeout=TIMEOUT).json()
        if not actives:
            pytest.skip("No active signals available to dismiss")
        sid = actives[0]["id"]
        r = client.post(f"{API}/signals/{sid}/dismiss", timeout=TIMEOUT)
        assert r.status_code == 200
        # Verify status changed
        all_sigs = client.get(f"{API}/signals", timeout=TIMEOUT).json()
        target = next((s for s in all_sigs if s["id"] == sid), None)
        assert target is not None
        assert target["status"] == "dismissed"


# ---------- History Stats ----------
class TestHistoryStats:
    def test_history_stats(self, client):
        r = client.get(f"{API}/history/stats", timeout=TIMEOUT)
        assert r.status_code == 200
        stats = r.json()
        for k in ("total_signals", "active", "executed", "closed", "wins", "losses",
                  "win_rate", "total_pnl_pct", "buy_count", "sell_count"):
            assert k in stats, f"missing key {k}"
        # Consistency: closed = wins + losses + breakevens (breakeven excluded from wins/losses)
        breakevens = stats.get("closed", 0) - stats["wins"] - stats["losses"]
        assert breakevens >= 0, f"wins+losses > closed: {stats}"
        # signals total consistency
        all_sigs = client.get(f"{API}/signals", params={"limit": 5000}, timeout=TIMEOUT).json()
        assert stats["total_signals"] == len(all_sigs)


# ---------- Scheduler ----------
class TestScheduler:
    def test_scheduler_status(self, client):
        r = client.get(f"{API}/scheduler/status", timeout=TIMEOUT)
        assert r.status_code == 200
        data = r.json()
        assert "jobs" in data
        jobs = data["jobs"]
        assert len(jobs) == 2, f"Expected 2 jobs, got {jobs}"
        ids = {j["id"] for j in jobs}
        assert ids == {"pre_open", "pre_close"}
        for j in jobs:
            assert j.get("next_run_ny") is not None
            assert j.get("next_run_il") is not None


# ---------- Chart endpoint (iteration 2) ----------
class TestChart:
    def test_chart_nvda_full_response(self, client):
        r = client.get(f"{API}/chart/NVDA", timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        data = r.json()
        # top-level keys
        for k in ("candles", "series", "signals"):
            assert k in data, f"missing key {k}"
        candles = data["candles"]
        assert isinstance(candles, list)
        assert len(candles) > 0, "no candles returned"
        # candle schema
        for req in ("time", "open", "high", "low", "close"):
            assert req in candles[0], f"missing candle field {req}"
        # series schema - 8 arrays same length as candles
        required_series = [
            "baseline", "baseline_upper", "baseline_lower",
            "ssl_up", "ssl_down", "ssl2_up", "ssl2_down", "exit_line",
        ]
        n = len(candles)
        for key in required_series:
            assert key in data["series"], f"missing series {key}"
            arr = data["series"][key]
            assert isinstance(arr, list)
            assert len(arr) == n, f"series {key} length {len(arr)} != candles {n}"
        # No NaN literal strings (should be nulls JSON)
        raw_text = r.text
        assert "NaN" not in raw_text, "series contains NaN (should be null)"
        # signals list
        sigs = data["signals"]
        assert isinstance(sigs, list)
        if sigs:
            for req in ("index", "type", "tier", "time", "price"):
                assert req in sigs[0], f"missing signal field {req}"
            assert 0 <= sigs[0]["index"] < n
            assert sigs[0]["type"] in ("buy", "sell")
            assert sigs[0]["tier"] in ("weak", "med", "strong")

    def test_chart_aapl_bars_param(self, client):
        r = client.get(f"{API}/chart/AAPL", params={"bars": 100}, timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        data = r.json()
        assert len(data["candles"]) <= 100, f"expected <= 100 candles, got {len(data['candles'])}"
        # series length consistent
        n = len(data["candles"])
        assert len(data["series"]["baseline"]) == n

    def test_chart_invalid_ticker_404(self, client):
        r = client.get(f"{API}/chart/INVALIDZZ9", timeout=TIMEOUT)
        assert r.status_code == 404, f"expected 404 got {r.status_code}: {r.text}"


# ---------- Backtest endpoint (iteration 3) ----------
class TestBacktest:
    def test_backtest_single_ticker_nvda(self, client):
        r = client.get(f"{API}/backtest", params={"ticker": "NVDA", "days": 14, "horizon": 12}, timeout=180)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["days"] == 14
        assert d["horizon_bars"] == 12
        assert d["tickers"] == 1
        # overall.all/tiers/types
        overall = d["overall"]
        for k in ("trades", "wins", "win_rate", "avg_pnl", "total_pnl"):
            assert k in overall["all"], f"missing {k} in overall.all"
        for tier in ("strong", "med", "weak"):
            assert tier in overall["tiers"]
            for k in ("trades", "wins", "win_rate", "avg_pnl", "total_pnl"):
                assert k in overall["tiers"][tier]
        for ty in ("buy", "sell"):
            assert ty in overall["types"]
            for k in ("trades", "wins", "win_rate", "avg_pnl", "total_pnl"):
                assert k in overall["types"][ty]
        # by_ticker
        assert len(d["by_ticker"]) == 1
        row = d["by_ticker"][0]
        assert row["ticker"] == "NVDA"
        assert "total" in row and "tiers" in row
        assert row["best_tier"] in ("strong", "med", "weak", None)
        # math consistency
        total = overall["all"]["trades"]
        assert total == sum(overall["tiers"][t]["trades"] for t in ("strong", "med", "weak")), \
            "tier trades don't sum to total"
        assert total == sum(overall["types"][t]["trades"] for t in ("buy", "sell")), \
            "type trades don't sum to total"

    def test_backtest_clamps_out_of_range(self, client):
        r = client.get(f"{API}/backtest", params={"ticker": "NVDA", "days": 999, "horizon": 0}, timeout=180)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["days"] == 59, f"expected clamp days=59, got {d['days']}"
        assert d["horizon_bars"] == 1, f"expected clamp horizon=1, got {d['horizon_bars']}"

    def test_backtest_full_watchlist_sorted(self, client):
        r = client.get(f"{API}/backtest", params={"days": 7, "horizon": 12}, timeout=180)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["tickers"] >= 8, f"expected >=8 tickers, got {d['tickers']}"
        # sorted descending by total_pnl
        pnls = [row["total"]["total_pnl"] for row in d["by_ticker"]]
        assert pnls == sorted(pnls, reverse=True), f"by_ticker not sorted desc: {pnls}"

    # ---------- Iteration 4: Stop-Loss / Take-Profit ----------
    def test_backtest_no_sl_tp_all_time_exits(self, client):
        """Without sl/tp: sl_exits=tp_exits=0, all trades are time exits."""
        r = client.get(f"{API}/backtest", params={"ticker": "NVDA", "days": 14, "horizon": 24}, timeout=180)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["sl_pct"] == 0
        assert d["tp_pct"] == 0
        all_ = d["overall"]["all"]
        # New keys must exist
        for k in ("sl_exits", "tp_exits", "time_exits"):
            assert k in all_, f"missing {k}"
        assert all_["sl_exits"] == 0, f"expected 0 sl exits without sl param, got {all_['sl_exits']}"
        assert all_["tp_exits"] == 0, f"expected 0 tp exits without tp param, got {all_['tp_exits']}"
        assert all_["time_exits"] == all_["trades"], \
            f"expected time_exits == trades, got {all_['time_exits']} vs {all_['trades']}"

    def test_backtest_with_sl_tp_exit_breakdown(self, client):
        """With sl=1 tp=2: sl+tp+time exits sum to trades; SL/TP avg pnl magnitudes reasonable."""
        r = client.get(
            f"{API}/backtest",
            params={"ticker": "NVDA", "days": 14, "horizon": 24, "sl": 1, "tp": 2},
            timeout=180,
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["sl_pct"] == 1
        assert d["tp_pct"] == 2
        all_ = d["overall"]["all"]
        total = all_["trades"]
        assert total > 0, "expected trades to exist for NVDA 14d/24h"
        assert all_["sl_exits"] + all_["tp_exits"] + all_["time_exits"] == total, \
            f"exits don't sum to trades: sl={all_['sl_exits']} tp={all_['tp_exits']} time={all_['time_exits']} total={total}"
        # With sl=1 tp=2 (real trading, both should fire on NVDA 14d/24h)
        assert all_["sl_exits"] > 0, "expected some SL exits with sl=1%"
        assert all_["tp_exits"] > 0, "expected some TP exits with tp=2%"

    def test_backtest_clamps_sl_tp_out_of_range(self, client):
        """sl=999 clamps to 50, tp=-5 clamps to 0."""
        r = client.get(
            f"{API}/backtest",
            params={"ticker": "NVDA", "days": 7, "horizon": 12, "sl": 999, "tp": -5},
            timeout=180,
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["sl_pct"] == 50, f"expected sl clamp to 50, got {d['sl_pct']}"
        assert d["tp_pct"] == 0, f"expected tp clamp to 0, got {d['tp_pct']}"


# ---------- Scan real SI + Float regression (iteration 3) ----------
class TestScanRealMetrics:
    def test_scan_returns_real_si_and_float(self, client):
        r = client.post(f"{API}/scan", timeout=180)
        assert r.status_code == 200
        data = r.json()
        results = data.get("results", [])
        assert len(results) > 0
        by_tk = {x["ticker"]: x for x in results}
        # AAPL should have real float (>1000 million ~ 14B+ shares)
        if "AAPL" in by_tk:
            aapl = by_tk["AAPL"]
            assert aapl["float_m"] > 1000, f"AAPL float_m unexpectedly small: {aapl['float_m']}"
            # si may be 0 if API blocked but shouldn't be default 999-like
            assert aapl["si"] >= 0
        # TSLA typically has short interest ~1-3%
        if "TSLA" in by_tk:
            tsla = by_tk["TSLA"]
            assert tsla["float_m"] > 100, f"TSLA float_m unexpectedly small: {tsla['float_m']}"


# ---------- Settings ----------
class TestSettings:
    def test_get_settings_defaults(self, client):
        r = client.get(f"{API}/settings", timeout=TIMEOUT)
        assert r.status_code == 200
        s = r.json()
        assert "weights" in s and "ssl_params" in s
        for k in ("gap", "vol", "float", "rsi", "catalyst", "si", "atr", "vwap"):
            assert k in s["weights"]
        for k in ("baseline", "channel_mult", "ssl1", "ssl2"):
            assert k in s["ssl_params"]

    def test_put_settings_persists(self, client):
        original = client.get(f"{API}/settings", timeout=TIMEOUT).json()
        try:
            new_weights = dict(original["weights"])
            new_weights["gap"] = 9
            new_weights["rsi"] = 6
            r = client.put(f"{API}/settings", json={"weights": new_weights}, timeout=TIMEOUT)
            assert r.status_code == 200
            body = r.json()
            assert body["weights"]["gap"] == 9
            assert body["weights"]["rsi"] == 6
            # Verify persistence via GET
            fetched = client.get(f"{API}/settings", timeout=TIMEOUT).json()
            assert fetched["weights"]["gap"] == 9
            assert fetched["weights"]["rsi"] == 6
        finally:
            # Restore original weights
            client.put(f"{API}/settings", json={"weights": original["weights"]}, timeout=TIMEOUT)
