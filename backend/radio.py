"""Live radio station service using the radio-browser.info public API.

Ethiopian stations (HTTPS only) + the single Israeli Amharic-carrying station
"Kan Reka" (כאן רק"ע — the Aliyah absorption network). Cached in memory.
"""
from __future__ import annotations

import asyncio
import time
from typing import Dict, List

import requests

API_BASES = [
    "https://de1.api.radio-browser.info",
    "https://nl1.api.radio-browser.info",
    "https://at1.api.radio-browser.info",
]
HEADERS = {"User-Agent": "AyineLight/1.0"}
CACHE_TTL = 60 * 60  # 1 hour

# Kan Reka (כאן רק"ע) — Israel's immigrant-absorption network, broadcasts in Amharic.
# HTTPS MP3 via StreamTheWorld redirect (plays natively in <audio>).
KAN_REKA = {
    "id": "kan-reka",
    "name": 'כאן רק"ע · Kan Reka',
    "stream": "https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_REKA.mp3",
    "favicon": "",
    "codec": "MP3",
    "bitrate": 128,
    "tags": ["amharic", "aliyah", "news"],
    "country": "Israel",
    "flag": "🇮🇱",
}

_cache: Dict[str, object] = {"ts": 0, "data": None}


def _fetch_country(country: str, limit: int = 40) -> List[dict]:
    last_err = None
    for base in API_BASES:
        try:
            url = f"{base}/json/stations/bycountryexact/{country}"
            r = requests.get(url, params={"order": "clickcount", "reverse": "true", "limit": limit},
                             headers=HEADERS, timeout=8)
            r.raise_for_status()
            return r.json()
        except Exception as e:  # noqa: BLE001
            last_err = e
            continue
    raise RuntimeError(f"radio-browser unavailable: {last_err}")


def _curate(stations: List[dict], country_label: str, flag: str, max_n: int) -> List[dict]:
    seen = set()
    out = []
    for s in stations:
        stream = s.get("url_resolved") or s.get("url") or ""
        name = (s.get("name") or "").strip()
        if not stream.startswith("https") or not name:
            continue
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "id": s.get("stationuuid"),
            "name": name,
            "stream": stream,
            "favicon": s.get("favicon") or "",
            "codec": s.get("codec") or "",
            "bitrate": s.get("bitrate") or 0,
            "tags": (s.get("tags") or "").split(",")[:3],
            "country": country_label,
            "flag": flag,
        })
        if len(out) >= max_n:
            break
    return out


def _build() -> List[dict]:
    try:
        et = _curate(_fetch_country("Ethiopia"), "Ethiopia", "🇪🇹", 10)
    except Exception:  # noqa: BLE001
        et = []
    return et + [KAN_REKA]


async def get_stations() -> List[dict]:
    now = time.time()
    if _cache["data"] and now - float(_cache["ts"]) < CACHE_TTL:
        return _cache["data"]  # type: ignore
    data = await asyncio.to_thread(_build)
    _cache["data"] = data
    _cache["ts"] = now
    return data
