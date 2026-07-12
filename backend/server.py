from fastapi import FastAPI, APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
import os
import asyncio
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import Optional
import uuid
from datetime import datetime, timezone, timedelta
import pytz

from engine import scan_ticker_sync, fetch_quotes_sync, fetch_price_sync, validate_ticker_sync, fetch_chart_sync, backtest_ticker_sync

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

NY = pytz.timezone("America/New_York")
IL = pytz.timezone("Asia/Jerusalem")

DEFAULT_WATCHLIST = ["AAPL", "MSFT", "NVDA", "TSLA", "AMZN", "GOOGL", "META", "AMD", "NFLX", "PLTR", "COIN", "INTC"]

DEFAULT_SETTINGS = {
    "id": "global",
    "weights": {"gap": 8, "vol": 7, "float": 5, "rsi": 5, "catalyst": 6, "si": 5, "atr": 4, "vwap": 3},
    "ssl_params": {
        "baseline": 60, "channel_mult": 0.2, "ssl1": 10, "ssl2": 5,
        "cont_atr": 0.9, "exit_len": 15, "atr_period": 14, "atr_mult": 1.0,
        "jma_phase": 3, "cooldown_bars": 3,
    },
    "min_score_alert": 0,
    "signal_lookback_bars": 6,
    "min_tier": "weak",
}

TIER_RANK = {"weak": 0, "med": 1, "strong": 2}


def now_iso():
    return datetime.now(timezone.utc).isoformat()


class TickerAdd(BaseModel):
    ticker: str


class SettingsUpdate(BaseModel):
    weights: Optional[dict] = None
    ssl_params: Optional[dict] = None
    min_score_alert: Optional[float] = None
    signal_lookback_bars: Optional[int] = None
    min_tier: Optional[str] = None


class CloseSignal(BaseModel):
    price: Optional[float] = None


async def get_settings():
    doc = await db.settings.find_one({"id": "global"}, {"_id": 0})
    if not doc:
        await db.settings.insert_one(dict(DEFAULT_SETTINGS))
        return dict(DEFAULT_SETTINGS)
    merged = dict(DEFAULT_SETTINGS)
    merged.update(doc)
    return merged


async def get_watchlist_tickers():
    docs = await db.watchlist.find({}, {"_id": 0}).to_list(500)
    return [d["ticker"] for d in docs]


class WSManager:
    def __init__(self):
        self.active = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, msg: dict):
        for ws in list(self.active):
            try:
                await ws.send_json(msg)
            except Exception:
                self.disconnect(ws)


ws_manager = WSManager()


@api_router.websocket("/ws")
async def ws_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


async def quotes_broadcaster():
    while True:
        try:
            if ws_manager.active:
                tickers = await get_watchlist_tickers()
                if tickers:
                    loop = asyncio.get_event_loop()
                    data = await loop.run_in_executor(None, fetch_quotes_sync, tickers)
                    await ws_manager.broadcast({"type": "quotes", "data": data})
                else:
                    await ws_manager.broadcast({"type": "ping"})
        except Exception as e:
            logger.warning(f"quotes broadcast failed: {e}")
            try:
                await ws_manager.broadcast({"type": "ping"})
            except Exception:
                pass
        await asyncio.sleep(60)


_scan_lock = asyncio.Lock()


async def run_scan(scan_type="manual"):
    async with _scan_lock:
        return await _run_scan_inner(scan_type)


async def _run_scan_inner(scan_type="manual"):
    settings = await get_settings()
    tickers = await get_watchlist_tickers()
    if not tickers:
        return {"scanned": 0, "new_signals": [], "results": []}
    loop = asyncio.get_event_loop()
    results = []
    new_signals = []
    sem = asyncio.Semaphore(4)

    async def scan_one(tk):
        async with sem:
            try:
                return await loop.run_in_executor(
                    None, scan_ticker_sync, tk, settings["ssl_params"], settings["weights"],
                    settings.get("signal_lookback_bars", 6))
            except Exception as e:
                logger.warning(f"scan failed {tk}: {e}")
                return None

    scan_results = await asyncio.gather(*[scan_one(t) for t in tickers])
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=4)).isoformat()
    min_tier_rank = TIER_RANK.get(settings.get("min_tier", "weak"), 0)
    for r in scan_results:
        if not r:
            continue
        results.append(r)
        sig = r.get("signal")
        if sig and r["score"] >= settings.get("min_score_alert", 0) and TIER_RANK.get(sig["tier"], 0) >= min_tier_rank:
            dup = await db.signals.find_one({
                "ticker": r["ticker"], "type": sig["type"], "status": "active",
                "created_at": {"$gte": cutoff},
            })
            if dup:
                continue
            doc = {
                "id": str(uuid.uuid4()),
                "ticker": r["ticker"],
                "type": sig["type"],
                "tier": sig["tier"],
                "price": r["price"],
                "reason": sig["reason"],
                "score": r["score"],
                "rsi": r["rsi"],
                "gap_pct": r["gap_pct"],
                "vol_ratio": r["vol_ratio"],
                "atr_pct": r["atr_pct"],
                "above_vwap": r["above_vwap"],
                "catalyst": r.get("catalyst", False),
                "news_title": r.get("news_title"),
                "bar_time": sig["bar_time"],
                "scan_type": scan_type,
                "status": "active",
                "created_at": now_iso(),
            }
            await db.signals.insert_one(dict(doc))
            new_signals.append(doc)
    scan_doc = {
        "id": str(uuid.uuid4()),
        "scan_type": scan_type,
        "scanned": len(results),
        "new_signals": len(new_signals),
        "results": results,
        "created_at": now_iso(),
    }
    await db.scans.insert_one(dict(scan_doc))
    logger.info(f"scan done ({scan_type}): {len(results)} tickers, {len(new_signals)} new signals")
    if new_signals:
        await ws_manager.broadcast({"type": "new_signals", "data": new_signals})
    await ws_manager.broadcast({"type": "scan_done", "data": {
        "scan_type": scan_type, "scanned": len(results), "new_signals": len(new_signals),
        "created_at": scan_doc["created_at"]}})
    return {"scanned": len(results), "new_signals": new_signals, "results": results}


scheduler = AsyncIOScheduler(timezone=NY)


async def scheduled_pre_open():
    await run_scan("pre_open")


async def scheduled_pre_close():
    await run_scan("pre_close")


@app.on_event("startup")
async def startup():
    tickers = await get_watchlist_tickers()
    if not tickers:
        for t in DEFAULT_WATCHLIST:
            await db.watchlist.insert_one({"id": str(uuid.uuid4()), "ticker": t, "added_at": now_iso()})
    await get_settings()
    scheduler.add_job(scheduled_pre_open, CronTrigger(day_of_week="mon-fri", hour=9, minute=0, timezone=NY), id="pre_open")
    scheduler.add_job(scheduled_pre_close, CronTrigger(day_of_week="mon-fri", hour=15, minute=30, timezone=NY), id="pre_close")
    scheduler.start()
    asyncio.create_task(quotes_broadcaster())


@api_router.get("/")
async def root():
    return {"message": "Trading Signals API"}


@api_router.get("/watchlist")
async def list_watchlist():
    return await db.watchlist.find({}, {"_id": 0}).sort("ticker", 1).to_list(500)


@api_router.post("/watchlist")
async def add_watchlist(body: TickerAdd):
    ticker = body.ticker.strip().upper()
    if not ticker:
        raise HTTPException(400, "טיקר ריק")
    existing = await db.watchlist.find_one({"ticker": ticker})
    if existing:
        raise HTTPException(409, f"{ticker} כבר ברשימת המעקב")
    loop = asyncio.get_event_loop()
    valid = await loop.run_in_executor(None, validate_ticker_sync, ticker)
    if not valid:
        raise HTTPException(404, f"לא נמצאו נתונים עבור {ticker}")
    doc = {"id": str(uuid.uuid4()), "ticker": ticker, "added_at": now_iso()}
    await db.watchlist.insert_one(dict(doc))
    return doc


@api_router.delete("/watchlist/{ticker}")
async def remove_watchlist(ticker: str):
    res = await db.watchlist.delete_one({"ticker": ticker.upper()})
    if res.deleted_count == 0:
        raise HTTPException(404, "לא נמצא")
    return {"ok": True}


@api_router.get("/stocks")
async def stocks():
    tickers = await get_watchlist_tickers()
    if not tickers:
        return []
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, fetch_quotes_sync, tickers)


@api_router.get("/chart/{ticker}")
async def chart_data(ticker: str, bars: int = 400):
    settings = await get_settings()
    loop = asyncio.get_event_loop()
    data = await loop.run_in_executor(
        None, fetch_chart_sync, ticker.upper(), settings["ssl_params"], min(max(bars, 50), 1000))
    if not data:
        raise HTTPException(404, f"לא נמצאו נתונים עבור {ticker.upper()}")
    return data


@api_router.post("/scan")
async def manual_scan():
    return await run_scan("manual")


@api_router.get("/scan/latest")
async def latest_scan():
    doc = await db.scans.find_one({}, {"_id": 0}, sort=[("created_at", -1)])
    return doc or {}


@api_router.get("/scans")
async def list_scans(limit: int = 20):
    return await db.scans.find({}, {"_id": 0, "results": 0}).sort("created_at", -1).to_list(min(max(limit, 1), 50))


@api_router.get("/scans/{scan_id}")
async def get_scan(scan_id: str):
    doc = await db.scans.find_one({"id": scan_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "סריקה לא נמצאה")
    return doc


@api_router.get("/signals")
async def list_signals(status: Optional[str] = None, ticker: Optional[str] = None,
                       type: Optional[str] = None, limit: int = 200):
    q = {}
    if status:
        q["status"] = status
    if ticker:
        q["ticker"] = ticker.upper()
    if type:
        q["type"] = type
    return await db.signals.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)


@api_router.post("/signals/{signal_id}/execute")
async def execute_signal(signal_id: str):
    sig = await db.signals.find_one({"id": signal_id}, {"_id": 0})
    if not sig:
        raise HTTPException(404, "איתות לא נמצא")
    if sig["status"] != "active":
        raise HTTPException(400, "האיתות כבר טופל")
    loop = asyncio.get_event_loop()
    price = await loop.run_in_executor(None, fetch_price_sync, sig["ticker"])
    price = price or sig["price"]
    await db.signals.update_one({"id": signal_id}, {"$set": {
        "status": "executed", "executed_price": price, "executed_at": now_iso()}})
    return await db.signals.find_one({"id": signal_id}, {"_id": 0})


@api_router.post("/signals/{signal_id}/close")
async def close_signal(signal_id: str, body: CloseSignal = CloseSignal()):
    sig = await db.signals.find_one({"id": signal_id}, {"_id": 0})
    if not sig:
        raise HTTPException(404, "איתות לא נמצא")
    if sig["status"] != "executed":
        raise HTTPException(400, "ניתן לסגור רק איתות שבוצע")
    price = body.price
    if price is None:
        loop = asyncio.get_event_loop()
        price = await loop.run_in_executor(None, fetch_price_sync, sig["ticker"])
    price = price or sig["price"]
    entry = sig.get("executed_price") or sig["price"]
    direction = 1 if sig["type"] == "buy" else -1
    pnl_pct = round((price - entry) / entry * 100 * direction, 2) if entry else 0
    await db.signals.update_one({"id": signal_id}, {"$set": {
        "status": "closed", "closed_price": price, "closed_at": now_iso(),
        "pnl_pct": pnl_pct, "result": "win" if pnl_pct > 0 else ("breakeven" if pnl_pct == 0 else "loss")}})
    return await db.signals.find_one({"id": signal_id}, {"_id": 0})


@api_router.post("/signals/{signal_id}/dismiss")
async def dismiss_signal(signal_id: str):
    res = await db.signals.update_one({"id": signal_id, "status": "active"}, {"$set": {
        "status": "dismissed", "dismissed_at": now_iso()}})
    if res.matched_count == 0:
        raise HTTPException(404, "איתות פעיל לא נמצא")
    return {"ok": True}


def _bt_agg(trades):
    if not trades:
        return {"trades": 0, "wins": 0, "win_rate": 0, "avg_pnl": 0, "total_pnl": 0,
                "sl_exits": 0, "tp_exits": 0, "time_exits": 0}
    wins = [t for t in trades if t["pnl_pct"] > 0]
    total = sum(t["pnl_pct"] for t in trades)
    return {
        "trades": len(trades), "wins": len(wins),
        "win_rate": round(len(wins) / len(trades) * 100, 1),
        "avg_pnl": round(total / len(trades), 3),
        "total_pnl": round(total, 2),
        "sl_exits": len([t for t in trades if t.get("exit_reason") == "sl"]),
        "tp_exits": len([t for t in trades if t.get("exit_reason") == "tp"]),
        "time_exits": len([t for t in trades if t.get("exit_reason") == "time"]),
    }


@api_router.get("/backtest")
async def backtest(days: int = 30, horizon: int = 12, ticker: Optional[str] = None,
                   sl: float = 0, tp: float = 0, slippage: float = 0):
    settings = await get_settings()
    days = min(max(days, 5), 59)
    horizon = min(max(horizon, 1), 200)
    sl = min(max(sl, 0), 50)
    tp = min(max(tp, 0), 100)
    slippage = min(max(slippage, 0), 5)
    tickers = [ticker.upper()] if ticker else await get_watchlist_tickers()
    if not tickers:
        raise HTTPException(400, "רשימת המעקב ריקה")
    loop = asyncio.get_event_loop()
    sem = asyncio.Semaphore(4)

    async def bt_one(tk):
        async with sem:
            try:
                return await loop.run_in_executor(
                    None, backtest_ticker_sync, tk, settings["ssl_params"], days, horizon, sl, tp, slippage)
            except Exception as e:
                logger.warning(f"backtest failed {tk}: {e}")
                return None

    results = [r for r in await asyncio.gather(*[bt_one(t) for t in tickers]) if r]
    if not results:
        raise HTTPException(404, "לא נמצאו נתונים לבדיקה")
    all_trades = [t for r in results for t in r["trades"]]
    tiers = ["strong", "med", "weak"]
    by_ticker = []
    for r in results:
        tier_stats = {t: _bt_agg([x for x in r["trades"] if x["tier"] == t]) for t in tiers}
        with_trades = [t for t in tiers if tier_stats[t]["trades"] > 0]
        best = max(with_trades, key=lambda t: tier_stats[t]["total_pnl"]) if with_trades else None
        by_ticker.append({
            "ticker": r["ticker"], "bars": r["bars"],
            "total": _bt_agg(r["trades"]), "tiers": tier_stats, "best_tier": best,
        })
    by_ticker.sort(key=lambda x: x["total"]["total_pnl"], reverse=True)
    overall_tiers = {t: _bt_agg([x for x in all_trades if x["tier"] == t]) for t in tiers}
    ot = [t for t in tiers if overall_tiers[t]["trades"] > 0]
    overall_best = max(ot, key=lambda t: overall_tiers[t]["total_pnl"]) if ot else None
    return {
        "days": days, "horizon_bars": horizon, "tickers": len(results),
        "sl_pct": sl, "tp_pct": tp, "slippage_pct": slippage,
        "overall": {
            "all": _bt_agg(all_trades),
            "tiers": overall_tiers,
            "types": {ty: _bt_agg([x for x in all_trades if x["type"] == ty]) for ty in ["buy", "sell"]},
            "best_tier": overall_best,
        },
        "by_ticker": by_ticker,
    }


@api_router.get("/history/stats")
async def history_stats():
    all_sigs = await db.signals.find(
        {}, {"_id": 0, "status": 1, "result": 1, "pnl_pct": 1, "type": 1, "tier": 1}).to_list(5000)
    closed = [s for s in all_sigs if s["status"] == "closed"]
    wins = [s for s in closed if s.get("result") == "win"]
    losses = [s for s in closed if s.get("result") == "loss"]
    decided = wins + losses
    total_pnl = round(sum(s.get("pnl_pct", 0) for s in closed), 2)
    return {
        "total_signals": len(all_sigs),
        "active": len([s for s in all_sigs if s["status"] == "active"]),
        "executed": len([s for s in all_sigs if s["status"] == "executed"]),
        "closed": len(closed),
        "wins": len(wins),
        "losses": len(losses),
        "win_rate": round(len(wins) / len(decided) * 100, 1) if decided else 0,
        "total_pnl_pct": total_pnl,
        "avg_pnl_pct": round(total_pnl / len(closed), 2) if closed else 0,
        "buy_count": len([s for s in all_sigs if s["type"] == "buy"]),
        "sell_count": len([s for s in all_sigs if s["type"] == "sell"]),
        "strong_count": len([s for s in all_sigs if s["tier"] == "strong"]),
    }


@api_router.get("/scheduler/status")
async def scheduler_status():
    jobs = []
    now_ny = datetime.now(NY)
    for job in scheduler.get_jobs():
        nrt = job.next_run_time
        jobs.append({
            "id": job.id,
            "next_run_ny": nrt.astimezone(NY).isoformat() if nrt else None,
            "next_run_il": nrt.astimezone(IL).isoformat() if nrt else None,
        })
    market_open = now_ny.replace(hour=9, minute=30, second=0, microsecond=0)
    market_close = now_ny.replace(hour=16, minute=0, second=0, microsecond=0)
    is_open = now_ny.weekday() < 5 and market_open <= now_ny < market_close
    last_scan = await db.scans.find_one({}, {"_id": 0, "results": 0}, sort=[("created_at", -1)])
    return {"jobs": jobs, "market_open": is_open, "ny_time": now_ny.isoformat(), "last_scan": last_scan}


@api_router.get("/settings")
async def read_settings():
    return await get_settings()


@api_router.put("/settings")
async def update_settings(body: SettingsUpdate):
    if body.min_tier and body.min_tier not in TIER_RANK:
        raise HTTPException(400, "עוצמה לא חוקית")
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.settings.update_one({"id": "global"}, {"$set": updates}, upsert=True)
    return await get_settings()


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    scheduler.shutdown(wait=False)
    client.close()
