import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RefreshCw, Plus, Search, Volume2, VolumeX } from "lucide-react";
import { api, TYPE_LABELS } from "@/lib/api";
import { playSignalSound, unlockAudio } from "@/lib/sound";
import { StockCard } from "@/components/StockCard";
import { SignalsTable } from "@/components/SignalsTable";

export default function Dashboard() {
  const navigate = useNavigate();
  const [stocks, setStocks] = useState([]);
  const [signals, setSignals] = useState([]);
  const [stocksLoading, setStocksLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [newTicker, setNewTicker] = useState(""); 
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem("sound_on") !== "0");
  const [live, setLive] = useState(false);
  const soundOnRef = useRef(soundOn);
  const seenIdsRef = useRef(null);

  const loadStocks = useCallback(() => {
    api.stocks().then((d) => { setStocks(d); setStocksLoading(false); }).catch(() => setStocksLoading(false));
  }, []);

  const loadSignals = useCallback(() => {
    api.signals()
      .then((d) => {
        if (seenIdsRef.current) {
          const fresh = d.filter((s) => s.status === "active" && !seenIdsRef.current.has(s.id));
          fresh.forEach((s) => {
            toast(`${s.type === "buy" ? "▲" : "▼"} איתות ${TYPE_LABELS[s.type]} חדש: ${s.ticker} - $${s.price}`, {
              style: {
                background: s.type === "buy" ? "#00D9A3" : "#FF5C5C",
                color: s.type === "buy" ? "#04342C" : "#4A1B0C",
                border: "none",
                fontWeight: 700,
              },
            });
            if (soundOnRef.current) playSignalSound(s.type);
          });
        }
        seenIdsRef.current = new Set(d.map((s) => s.id));
        setSignals(d.filter((s) => s.status === "active" || s.status === "executed"));
      })
      .catch(() => {});
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundOnRef.current = next;
    localStorage.setItem("sound_on", next ? "1" : "0");
    if (next) {
      unlockAudio();
      playSignalSound("buy");
    }
  };

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let ws;
    const connect = () => {
      const url = process.env.REACT_APP_BACKEND_URL.replace(/^http/, "ws") + "/api/ws";
      ws = new WebSocket(url);
      ws.onopen = () => {
        retry = 0;
        setLive(true);
      };
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === "quotes") {
            setStocks(msg.data);
            setStocksLoading(false);
          } else if (msg.type === "new_signals" || msg.type === "scan_done") {
            loadSignals();
          }
        } catch {}
      };
      ws.onclose = () => {
        setLive(false);
        if (!stopped) setTimeout(connect, Math.min(15000, 2000 * ++retry));
      };
      ws.onerror = () => ws.close();
    };
    connect();
    return () => {
      stopped = true;
      if (ws) ws.close();
    };
  }, [loadSignals]);

  useEffect(() => {
    loadStocks();
    loadSignals();
    if (live) return;
    const t1 = setInterval(loadStocks, 60000);
    const t2 = setInterval(loadSignals, 30000);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [live, loadStocks, loadSignals]);

  const runScan = async () => {
    setScanning(true);
    try {
      const res = await api.scan();
      toast.success(`הסריקה הושלמה: ${res.scanned} מניות נסרקו, ${res.new_signals.length} איתותים חדשים`);
      loadSignals();
    } catch {
      toast.error("הסריקה נכשלה - נסה שוב");
    } finally {
      setScanning(false);
    }
  };

  const addTicker = async (e) => {
    e.preventDefault();
    if (!newTicker.trim()) return;
    try {
      await api.addTicker(newTicker);
      toast.success(`${newTicker.toUpperCase()} נוסף לרשימת המעקב`);
      setNewTicker("");
      setStocksLoading(true);
      loadStocks();
    } catch (err) {
      toast.error(err.response?.data?.detail || "הוספה נכשלה");
    }
  };

  const removeTicker = async (ticker) => {
    try {
      await api.removeTicker(ticker);
      setStocks((prev) => prev.filter((s) => s.ticker !== ticker));
      toast.success(`${ticker} הוסר מרשימת המעקב`);
    } catch {
      toast.error("הסרה נכשלה");
    }
  };

  const doAction = async (fn, s, msg) => {
    try {
      await fn(s.id);
      toast.success(msg);
      loadSignals();
    } catch (err) {
      toast.error(err.response?.data?.detail || "הפעולה נכשלה");
    }
  };

  const filtered = signals.filter(
    (s) =>
      (!search || s.ticker.includes(search.toUpperCase())) &&
      (!typeFilter || s.type === typeFilter) &&
      (!tierFilter || s.tier === tierFilter)
  );

  const selectCls =
    "bg-[#12161C] border border-[#272A30] text-[#F3F4F6] text-xs rounded-sm px-2 py-1.5 mono focus:outline-none focus:border-[#FFB000]";

  return (
    <div className="p-4 md:p-6 space-y-6" data-testid="dashboard-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black tracking-tight">דשבורד איתותים</h1>
            <span
              data-testid="live-indicator"
              className={`flex items-center gap-1.5 mono text-[10px] font-bold px-2 py-0.5 rounded-sm border ${
                live ? "text-[#00D9A3] border-[#0A5C46] bg-[#00D9A3]/10" : "text-[#5B6470] border-[#272A30]"
              }`}
              title={live ? "מחובר ב-WebSocket - עדכונים בזמן אמת" : "מנותק - מתעדכן ב-polling"}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${live ? "bg-[#00D9A3] pulse-dot" : "bg-[#5B6470]"}`} />
              {live ? "LIVE" : "POLL"}
            </span>
          </div>
          <p className="text-xs text-[#5B6470] mt-0.5">
            סריקה אוטומטית 30 דקות לפני פתיחת המסחר (16:00 IL) ולפני סגירה (22:30 IL)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            data-testid="sound-toggle"
            onClick={toggleSound}
            title={soundOn ? "כבה צליל התראות" : "הפעל צליל התראות"}
            className={`flex items-center justify-center w-9 h-9 rounded-sm border transition-colors ${
              soundOn ? "border-[#8A6410] text-[#FFB000]" : "border-[#272A30] text-[#5B6470] hover:text-[#9CA3AF]"
            }`}
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            data-testid="manual-scan-btn"
            onClick={runScan}
            disabled={scanning}
            className="flex items-center gap-2 bg-[#FFB000] text-[#0A0C0F] font-bold text-sm px-4 py-2 rounded-sm hover:bg-[#FFC233] disabled:opacity-60 transition-colors"
          >
            <RefreshCw size={15} className={scanning ? "animate-spin" : ""} />
            {scanning ? "סורק..." : "סרוק עכשיו"}
          </button>
        </div>
      </div>

      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF]">
            רשימת מעקב <span className="text-[#5B6470]">({stocks.length})</span>
          </h2>
          <form onSubmit={addTicker} className="flex items-center gap-2">
            <input
              data-testid="add-ticker-input"
              value={newTicker}
              onChange={(e) => setNewTicker(e.target.value)}
              placeholder="הוסף טיקר (AAPL)"
              className="bg-[#12161C] border border-[#272A30] text-sm rounded-sm px-3 py-1.5 w-40 mono focus:outline-none focus:border-[#FFB000] placeholder:text-[#5B6470]"
            />
            <button
              type="submit"
              data-testid="add-ticker-btn"
              className="flex items-center gap-1 border border-[#272A30] text-[#9CA3AF] text-sm px-3 py-1.5 rounded-sm hover:text-[#FFB000] hover:border-[#8A6410] transition-colors"
            >
              <Plus size={14} /> הוסף
            </button>
          </form>
        </div>
        {stocksLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="panel h-24 animate-pulse" />
            ))}
          </div>
        ) : stocks.length === 0 ? (
          <div className="panel p-8 text-center text-[#5B6470] text-sm" data-testid="empty-watchlist">
            רשימת המעקב ריקה - הוסף טיקר כדי להתחיל
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {stocks.map((s) => (
              <StockCard key={s.ticker} stock={s} onRemove={removeTicker} onOpen={(t) => navigate(`/chart/${t}`)} />
            ))}
          </div>
        )}
      </section>

      <section aria-live="polite">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF]">
            איתותים פעילים <span className="text-[#5B6470]">({filtered.length})</span>
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute top-1/2 -translate-y-1/2 start-2 text-[#5B6470]" />
              <input
                data-testid="signals-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="חיפוש טיקר"
                className="bg-[#12161C] border border-[#272A30] text-xs rounded-sm ps-7 pe-2 py-1.5 w-32 mono focus:outline-none focus:border-[#FFB000] placeholder:text-[#5B6470]"
              />
            </div>
            <select data-testid="type-filter" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={selectCls}>
              <option value="">הכל</option>
              <option value="buy">קנייה</option>
              <option value="sell">מכירה</option>
            </select>
            <select data-testid="tier-filter" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className={selectCls}>
              <option value="">כל עוצמה</option>
              <option value="strong">חזק</option>
              <option value="med">בינוני</option>
              <option value="weak">חלש</option>
            </select>
          </div>
        </div>
        <div className="panel">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-[#5B6470] text-sm" data-testid="empty-signals">
              אין איתותים פעילים כרגע - הרץ סריקה או המתן לסריקה המתוזמנת
            </div>
          ) : (
            <SignalsTable
              signals={filtered}
              onExecute={(s) => doAction(api.executeSignal, s, `${s.ticker} סומן כבוצע במחיר השוק`)}
              onClose={(s) => doAction(api.closeSignal, s, `הפוזיציה ב-${s.ticker} נסגרה`)}
              onDismiss={(s) => doAction(api.dismissSignal, s, `האיתות של ${s.ticker} בוטל`)}
            />
          )}
        </div>
      </section>
    </div>
  );
}
