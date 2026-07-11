import math

def sma(values, period):
    out = [float("nan")] * len(values)
    s = 0.0
    for i, v in enumerate(values):
        s += v
        if i >= period:
            s -= values[i - period]
        if i >= period - 1:
            out[i] = s / period
    return out

def wma(values, period):
    out = [float("nan")] * len(values)
    denom = period * (period + 1) / 2
    for i in range(period - 1, len(values)):
        s = sum(values[i - j] * (period - j) for j in range(period))
        out[i] = s / denom
    return out

def hma(values, period):
    half = max(1, round(period / 2))
    sqrt_p = max(1, round(math.sqrt(period)))
    wma_half = wma(values, half)
    wma_full = wma(values, period)
    diff = [
        2 * wma_half[i] - wma_full[i] if not (math.isnan(wma_half[i]) or math.isnan(wma_full[i])) else float("nan")
        for i in range(len(values))
    ]
    return wma(diff, sqrt_p)

def jma_approx(values, length, phase=3, power=1):
    phase_ratio = 0.5 if phase < -100 else (2.5 if phase > 100 else phase / 100 + 1.5)
    beta = 0.45 * (length - 1) / (0.45 * (length - 1) + 2)
    alpha = beta ** power
    out = [float("nan")] * len(values)
    e0 = e1 = e2 = jma = 0.0
    for i, v in enumerate(values):
        e0 = (1 - alpha) * v + alpha * e0
        e1 = (v - e0) * (1 - beta) + beta * e1
        e2 = (e0 + phase_ratio * e1 - jma) * (1 - alpha) ** 2 + (alpha ** 2) * e2
        jma = e2 + jma
        out[i] = jma
    return out

def atr(candles, period):
    tr = []
    for i, c in enumerate(candles):
        if i == 0:
            tr.append(c["high"] - c["low"])
        else:
            pc = candles[i - 1]["close"]
            tr.append(max(c["high"] - c["low"], abs(c["high"] - pc), abs(c["low"] - pc)))
    out = [float("nan")] * len(candles)
    prev = None
    for i in range(len(candles)):
        if i == period - 1:
            prev = sum(tr[:period]) / period
            out[i] = prev
        elif i >= period:
            prev = (prev * (period - 1) + tr[i]) / period
            out[i] = prev
    return out

def rsi(closes, period=14):
    if len(closes) < period + 1:
        return 50.0
    gains, losses = [], []
    for i in range(1, len(closes)):
        d = closes[i] - closes[i - 1]
        gains.append(max(0, d))
        losses.append(max(0, -d))
    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period
    for i in range(period, len(gains)):
        avg_gain = (avg_gain * (period - 1) + gains[i]) / period
        avg_loss = (avg_loss * (period - 1) + losses[i]) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100 - (100 / (1 + rs))

def to_heikin_ashi(raw):
    ha = []
    for i, c in enumerate(raw):
        ha_close = (c["open"] + c["high"] + c["low"] + c["close"]) / 4
        ha_open = (c["open"] + c["close"]) / 2 if i == 0 else (ha[i - 1]["open"] + ha[i - 1]["close"]) / 2
        ha_high = max(c["high"], ha_open, ha_close)
        ha_low = min(c["low"], ha_open, ha_close)
        ha.append({"time": c.get("time"), "open": ha_open, "high": ha_high, "low": ha_low, "close": ha_close})
    return ha

def compute_ssl_series(ha, p):
    closes = [c["close"] for c in ha]
    highs = [c["high"] for c in ha]
    lows = [c["low"] for c in ha]
    baseline = hma(closes, int(p["baseline"]))
    atr_arr = atr(ha, int(p["atr_period"]))
    exit_line = hma(closes, int(p.get("exit_len", 15)))
    ch = p.get("atr_mult", 1.0) * p.get("channel_mult", 0.2)
    baseline_upper = [baseline[i] + atr_arr[i] * ch if not (math.isnan(baseline[i]) or math.isnan(atr_arr[i])) else float("nan") for i in range(len(ha))]
    baseline_lower = [baseline[i] - atr_arr[i] * ch if not (math.isnan(baseline[i]) or math.isnan(atr_arr[i])) else float("nan") for i in range(len(ha))]
    sma_high = sma(highs, int(p["ssl1"]))
    sma_low = sma(lows, int(p["ssl1"]))
    ssl2_high = jma_approx(highs, int(p["ssl2"]), p.get("jma_phase", 3))
    ssl2_low = jma_approx(lows, int(p["ssl2"]), p.get("jma_phase", 3))
    hlv = hlv2 = 0
    ssl_up = [float("nan")] * len(ha)
    ssl_down = [float("nan")] * len(ha)
    ssl2_up = [float("nan")] * len(ha)
    ssl2_down = [float("nan")] * len(ha)
    signals = [None] * len(ha)
    for i in range(len(ha)):
        if not math.isnan(sma_high[i]) and not math.isnan(sma_low[i]):
            if closes[i] > sma_high[i]:
                hlv = 1
            elif closes[i] < sma_low[i]:
                hlv = -1
        ssl_up[i] = sma_low[i] if hlv < 0 else sma_high[i]
        ssl_down[i] = sma_high[i] if hlv < 0 else sma_low[i]
        if not math.isnan(ssl2_high[i]) and not math.isnan(ssl2_low[i]):
            if closes[i] > ssl2_high[i]:
                hlv2 = 1
            elif closes[i] < ssl2_low[i]:
                hlv2 = -1
        ssl2_up[i] = ssl2_low[i] if hlv2 < 0 else ssl2_high[i]
        ssl2_down[i] = ssl2_high[i] if hlv2 < 0 else ssl2_low[i]
        if i > 0 and not math.isnan(baseline[i]) and not math.isnan(baseline[i - 1]):
            baseline_up = closes[i - 1] <= baseline[i - 1] and closes[i] > baseline[i]
            baseline_down = closes[i - 1] >= baseline[i - 1] and closes[i] < baseline[i]
            ssl1_up = ssl_up[i - 1] <= ssl_down[i - 1] and ssl_up[i] > ssl_down[i]
            ssl1_down = ssl_up[i - 1] >= ssl_down[i - 1] and ssl_up[i] < ssl_down[i]
            cont_move = (not math.isnan(atr_arr[i])) and abs(closes[i] - closes[i - 1]) > atr_arr[i] * p["cont_atr"]
            aligned_up = closes[i] > baseline[i] and hlv == 1 and hlv2 == 1
            aligned_down = closes[i] < baseline[i] and hlv == -1 and hlv2 == -1
            if ssl1_up and aligned_up and cont_move:
                signals[i] = ("buy", "strong")
            elif ssl1_down and aligned_down and cont_move:
                signals[i] = ("sell", "strong")
            elif ssl1_up:
                signals[i] = ("buy", "med")
            elif ssl1_down:
                signals[i] = ("sell", "med")
            elif baseline_up:
                signals[i] = ("buy", "weak")
            elif baseline_down:
                signals[i] = ("sell", "weak")
    return {
        "baseline": baseline, "baseline_upper": baseline_upper, "baseline_lower": baseline_lower,
        "ssl_up": ssl_up, "ssl_down": ssl_down, "ssl2_up": ssl2_up, "ssl2_down": ssl2_down,
        "exit_line": exit_line, "signals": signals,
    }

def compute_ssl_signals(ha, p):
    return compute_ssl_series(ha, p)["signals"]

def compute_scanner_score(metrics, weights):
    gap_pct = metrics["gap_pct"]
    vol_ratio = metrics["vol_ratio"]
    flt = metrics["float_m"]
    norms = {
        "gap": max(0, min(1, gap_pct / 10)),
        "vol": max(0, min(1, vol_ratio / 5)),
        "float": 1 if flt <= 5 else (0.8 if flt <= 10 else (0.5 if flt <= 30 else (0.25 if flt <= 75 else 0))),
        "rsi": max(0, min(1, 1 - abs(metrics["rsi"] - 65) / 65)),
        "catalyst": 1 if metrics.get("catalyst") else 0,
        "si": max(0, min(1, metrics.get("si", 0) / 30)),
        "atr": max(0, min(1, metrics["atr_pct"] / 8)),
        "vwap": 1 if metrics.get("above_vwap") else 0,
    }
    total_weight = sum(weights.values()) or 1
    raw = sum(weights[k] * norms[k] for k in weights if k in norms)
    return max(0, min(100, round((raw / total_weight) * 100)))
