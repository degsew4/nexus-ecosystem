import time
import logging
import yfinance as yf
from indicators import to_heikin_ashi, compute_ssl_signals, compute_ssl_series, compute_scanner_score, rsi, atr

logger = logging.getLogger(__name__)

REASONS = {
    ("buy", "strong"): "היפוך SSL1 מעלה + מחיר מעל Baseline + אישור SSL2 + תנועת ATR חזקה",
    ("sell", "strong"): "היפוך SSL1 מטה + מחיר מתחת ל-Baseline + אישור SSL2 + תנועת ATR חזקה",
    ("buy", "med"): "היפוך ערוץ SSL1 כלפי מעלה",
    ("sell", "med"): "היפוך ערוץ SSL1 כלפי מטה",
    ("buy", "weak"): "חציית Baseline (HMA) כלפי מעלה",
    ("sell", "weak"): "חציית Baseline (HMA) כלפי מטה",
}

_quotes_cache = {"ts": 0, "key": "", "data": None}
_info_cache = {}
_news_cache = {}

def fetch_catalyst_sync(t_obj, ticker, window_hours=24):
    now = time.time()
    c = _news_cache.get(ticker)
    if c and now - c["ts"] < 1800:
        return c["count"], c["title"]
    count, title = 0, None
    try:
        from datetime import datetime, timezone, timedelta
        cutoff = datetime.now(timezone.utc) - timedelta(hours=window_hours)
        for item in (t_obj.news or []):
            content = item.get("content", item)
            pub = content.get("pubDate") or content.get("providerPublishTime")
            if pub is None:
                continue
            if isinstance(pub, (int, float)):
                dt = datetime.fromtimestamp(pub, tz=timezone.utc)
            else:
                dt = datetime.fromisoformat(str(pub).replace("Z", "+00:00"))
            if dt >= cutoff:
                count += 1
                if title is None:
                    title = content.get("title")
    except Exception as e:
        logger.warning(f"news fetch failed {ticker}: {e}")
    _news_cache[ticker] = {"ts": now, "count": count, "title": title}
    return count, title

def fetch_si_float_sync(t_obj, ticker):
    now = time.time()
    c = _info_cache.get(ticker)
    if c and now - c["ts"] < 43200:
        return c["si"], c["float_m"]
    si, float_m = 0.0, 999.0
    try:
        info = t_obj.info
        spf = info.get("shortPercentOfFloat")
        if spf:
            si = round(spf * 100, 2)
        fs = info.get("floatShares") or info.get("sharesOutstanding")
        if fs:
            float_m = round(fs / 1e6, 1)
    except Exception:
        try:
            shares = t_obj.fast_info.get("shares")
            if shares:
                float_m = round(shares / 1e6, 1)
        except Exception:
            pass
    _info_cache[ticker] = {"ts": now, "si": si, "float_m": float_m}
    return si, float_m

def _df_to_candles(df):
    candles = []
    for idx, row in df.iterrows():
        if any(map(lambda v: v != v, [row["Open"], row["High"], row["Low"], row["Close"]])):
            continue
        candles.append({
            "time": idx.isoformat(),
            "open": float(row["Open"]), "high": float(row["High"]),
            "low": float(row["Low"]), "close": float(row["Close"]),
            "volume": float(row.get("Volume", 0) or 0),
        })
    return candles

def fetch_quotes_sync(tickers):
    key = ",".join(sorted(tickers))
    now = time.time()
    if _quotes_cache["data"] is not None and _quotes_cache["key"] == key and now - _quotes_cache["ts"] < 60:
        return _quotes_cache["data"]
    result = []
    daily = yf.download(tickers, period="1mo", interval="1d", group_by="ticker", progress=False, threads=True)
    intra = yf.download(tickers, period="1d", interval="5m", group_by="ticker", progress=False, threads=True)
    for t in tickers:
        try:
            d = daily[t] if len(tickers) > 1 else daily
            d = d.dropna(subset=["Close"])
            if d.empty:
                continue
            try:
                i = intra[t] if len(tickers) > 1 else intra
                i = i.dropna(subset=["Close"])
            except Exception:
                i = None
            price = float(i["Close"].iloc[-1]) if i is not None and not i.empty else float(d["Close"].iloc[-1])
            prev_close = float(d["Close"].iloc[-2]) if len(d) >= 2 else float(d["Close"].iloc[-1])
            spark = [round(float(v), 4) for v in (i["Close"].tolist() if i is not None and not i.empty else d["Close"].tail(30).tolist())]
            if len(spark) > 60:
                spark = spark[::max(1, len(spark) // 60)]
            volume = float(i["Volume"].sum()) if i is not None and not i.empty else float(d["Volume"].iloc[-1])
            result.append({
                "ticker": t,
                "price": round(price, 4),
                "prev_close": round(prev_close, 4),
                "change_pct": round((price - prev_close) / prev_close * 100, 2) if prev_close else 0,
                "volume": int(volume),
                "sparkline": spark,
            })
        except Exception as e:
            logger.warning(f"quote failed for {t}: {e}")
    _quotes_cache.update({"ts": now, "key": key, "data": result})
    return result

def scan_ticker_sync(ticker, ssl_params, weights, lookback_bars=6):
    t = yf.Ticker(ticker)
    intra_df = t.history(period="5d", interval="5m")
    daily_df = t.history(period="3mo", interval="1d")
    if intra_df.empty or daily_df.empty:
        return None
    candles = _df_to_candles(intra_df)
    if len(candles) < 30:
        return None
    price = candles[-1]["close"]
    daily_closes = [float(v) for v in daily_df["Close"].dropna().tolist()]
    prev_close = daily_closes[-2] if len(daily_closes) >= 2 else daily_closes[-1]
    gap_pct = (price - prev_close) / prev_close * 100 if prev_close else 0
    avg_vol = float(daily_df["Volume"].tail(20).mean() or 1)
    last_day = candles[-1]["time"][:10]
    today_candles = [c for c in candles if c["time"][:10] == last_day]
    today_vol = sum(c["volume"] for c in today_candles)
    vol_ratio = today_vol / avg_vol if avg_vol else 0
    rsi_val = rsi(daily_closes, 14)
    daily_candles = _df_to_candles(daily_df)
    atr_arr = atr(daily_candles, 14)
    atr_val = atr_arr[-1] if atr_arr and atr_arr[-1] == atr_arr[-1] else 0
    atr_pct = atr_val / price * 100 if price else 0
    tv = sum(c["volume"] for c in today_candles)
    vwap = sum(((c["high"] + c["low"] + c["close"]) / 3) * c["volume"] for c in today_candles) / tv if tv else price
    float_m = 999.0
    si = 0.0
    try:
        si, float_m = fetch_si_float_sync(t, ticker)
    except Exception:
        pass
    news_count, news_title = fetch_catalyst_sync(t, ticker)
    metrics = {
        "gap_pct": gap_pct, "vol_ratio": vol_ratio, "float_m": float_m,
        "rsi": rsi_val, "atr_pct": atr_pct, "above_vwap": price > vwap,
        "si": si, "catalyst": 1 if news_count > 0 else 0,
    }
    score = compute_scanner_score(metrics, weights)
    ha = to_heikin_ashi(candles)
    signals = compute_ssl_signals(ha, ssl_params)
    found = None
    for i in range(len(signals) - 1, max(len(signals) - 1 - lookback_bars, 0), -1):
        if signals[i]:
            found = (signals[i], candles[i])
            break
    return {
        "ticker": ticker,
        "price": round(price, 4),
        "gap_pct": round(gap_pct, 2),
        "vol_ratio": round(vol_ratio, 2),
        "rsi": round(rsi_val, 1),
        "atr_pct": round(atr_pct, 2),
        "above_vwap": price > vwap,
        "float_m": float_m,
        "si": si,
        "catalyst": news_count > 0,
        "news_count": news_count,
        "news_title": news_title,
        "score": score,
        "signal": None if not found else {
            "type": found[0][0],
            "tier": found[0][1],
            "bar_time": found[1]["time"],
            "reason": REASONS[(found[0][0], found[0][1])],
        },
    }

def fetch_chart_sync(ticker, ssl_params, max_bars=400):
    t = yf.Ticker(ticker)
    df = t.history(period="5d", interval="5m")
    if df.empty:
        return None
    raw = _df_to_candles(df)
    if len(raw) < 25:
        return None
    ha = to_heikin_ashi(raw)
    series = compute_ssl_series(ha, ssl_params)
    start = max(0, len(ha) - max_bars)

    def clean(arr):
        return [None if v != v else round(v, 4) for v in arr[start:]]

    candles = [
        {"time": c["time"], "open": round(c["open"], 4), "high": round(c["high"], 4),
         "low": round(c["low"], 4), "close": round(c["close"], 4)}
        for c in ha[start:]
    ]
    sigs = [
        {"index": i - start, "type": s[0], "tier": s[1], "time": ha[i]["time"], "price": round(ha[i]["close"], 4)}
        for i, s in enumerate(series["signals"]) if s and i >= start
    ]
    return {
        "ticker": ticker,
        "candles": candles,
        "series": {k: clean(series[k]) for k in
                   ["baseline", "baseline_upper", "baseline_lower", "ssl_up", "ssl_down", "ssl2_up", "ssl2_down", "exit_line"]},
        "signals": sigs,
    }


def backtest_ticker_sync(ticker, ssl_params, days=30, horizon=12, sl_pct=0.0, tp_pct=0.0, slippage_pct=0.0):
    t = yf.Ticker(ticker)
    df = t.history(period=f"{days}d", interval="5m")
    if df.empty:
        return None
    candles = _df_to_candles(df)
    if len(candles) < 60:
        return None
    ha = to_heikin_ashi(candles)
    signals = compute_ssl_signals(ha, ssl_params)
    cooldown = int(ssl_params.get("cooldown_bars", 3))
    trades = []
    last_idx = -999
    n = len(candles)
    for i, sig in enumerate(signals):
        if not sig or i - last_idx < cooldown:
            continue
        if i + horizon >= n:
            break
        last_idx = i
        entry = candles[i]["close"]
        direction = 1 if sig[0] == "buy" else -1
        exit_p = candles[i + horizon]["close"]
        exit_reason = "time"
        if entry and (sl_pct > 0 or tp_pct > 0):
            if direction == 1:
                sl_price = entry * (1 - sl_pct / 100) if sl_pct > 0 else None
                tp_price = entry * (1 + tp_pct / 100) if tp_pct > 0 else None
            else:
                sl_price = entry * (1 + sl_pct / 100) if sl_pct > 0 else None
                tp_price = entry * (1 - tp_pct / 100) if tp_pct > 0 else None
            for j in range(i + 1, i + horizon + 1):
                c = candles[j]
                hit_sl = sl_price is not None and ((direction == 1 and c["low"] <= sl_price) or (direction == -1 and c["high"] >= sl_price))
                hit_tp = tp_price is not None and ((direction == 1 and c["high"] >= tp_price) or (direction == -1 and c["low"] <= tp_price))
                if hit_sl:
                    exit_p, exit_reason = sl_price, "sl"
                    break
                if hit_tp:
                    exit_p, exit_reason = tp_price, "tp"
                    break
        pnl = 0
        if entry:
            eff_entry = entry * (1 + slippage_pct / 100 * direction)
            eff_exit = exit_p * (1 - slippage_pct / 100 * direction)
            pnl = (eff_exit - eff_entry) / eff_entry * 100 * direction
        trades.append({
            "type": sig[0], "tier": sig[1], "time": candles[i]["time"],
            "entry": round(entry, 4), "exit": round(exit_p, 4), "pnl_pct": round(pnl, 3),
            "exit_reason": exit_reason,
        })
    return {"ticker": ticker, "bars": n, "trades": trades}


def fetch_price_sync(ticker):
    t = yf.Ticker(ticker)
    df = t.history(period="1d", interval="5m")
    if df.empty:
        df = t.history(period="5d", interval="1d")
    if df.empty:
        return None
    return round(float(df["Close"].dropna().iloc[-1]), 4)

def validate_ticker_sync(ticker):
    try:
        df = yf.Ticker(ticker).history(period="5d", interval="1d")
        return not df.empty
    except Exception:
        return False
