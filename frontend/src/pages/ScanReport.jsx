import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { RefreshCw, Search, Newspaper, ArrowUp, ArrowDown } from "lucide-react";
import { api, TIER_LABELS, TYPE_LABELS, SCAN_LABELS } from "@/lib/api";

const fmtTime = (iso) =>
  iso ? new Date(iso).toLocaleString("he-IL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

const ScoreBadge = ({ score }) => (
  <span
    className={`mono font-bold text-sm px-2.5 py-0.5 rounded-sm border ${
      score >= 70
        ? "text-[#00D9A3] border-[#0A5C46] bg-[#00D9A3]/10"
        : score >= 40
        ? "text-[#FFB000] border-[#8A6410] bg-[#FFB000]/10"
        : "text-[#5B6470] border-[#272A30]"
    }`}
  >
    {score}
  </span>
);

export default function ScanReport() {
  const [scans, setScans] = useState([]);
  const [scanId, setScanId] = useState("");
  const [scan, setScan] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [search, setSearch] = useState("");

  const loadList = useCallback(async (selectFirst = true) => {
    try {
      const list = await api.scans();
      setScans(list);
      if (selectFirst && list.length) {
        setScanId(list[0].id);
      }
      return list;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  useEffect(() => {
    if (!scanId) return;
    api.scanById(scanId).then(setScan).catch(() => toast.error("טעינת הדוח נכשלה"));
  }, [scanId]);

  const runScan = async () => {
    setScanning(true);
    try {
      await api.scan();
      toast.success("הסריקה הושלמה - הדוח עודכן");
      await loadList(true);
    } catch {
      toast.error("הסריקה נכשלה");
    } finally {
      setScanning(false);
    }
  };

  const results = [...(scan?.results || [])]
    .sort((a, b) => b.score - a.score)
    .filter((r) => !search || r.ticker.includes(search.toUpperCase()));
  const avgScore = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length) : 0;
  const withSignal = (scan?.results || []).filter((r) => r.signal).length;
  const withNews = (scan?.results || []).filter((r) => r.news_count > 0).length;

  const selectCls =
    "bg-[#12161C] border border-[#272A30] text-[#F3F4F6] text-xs rounded-sm px-2 py-1.5 mono focus:outline-none focus:border-[#FFB000]";

  return (
    <div className="p-4 md:p-6 space-y-6" data-testid="report-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">דוח סריקה</h1>
          <p className="text-xs text-[#5B6470] mt-0.5">כל המניות שנסרקו, מדורגות לפי מודל הניקוד - כמו הסורק המקורי, על דאטה חי</p>
        </div>
        <div className="flex items-center gap-2">
          <select data-testid="scan-select" value={scanId} onChange={(e) => setScanId(e.target.value)} className={selectCls}>
            {scans.map((s) => (
              <option key={s.id} value={s.id}>
                {SCAN_LABELS[s.scan_type] || s.scan_type} · {fmtTime(s.created_at)}
              </option>
            ))}
          </select>
          <button
            data-testid="report-scan-btn"
            onClick={runScan}
            disabled={scanning}
            className="flex items-center gap-2 bg-[#FFB000] text-[#0A0C0F] font-bold text-sm px-4 py-2 rounded-sm hover:bg-[#FFC233] disabled:opacity-60 transition-colors"
          >
            <RefreshCw size={15} className={scanning ? "animate-spin" : ""} />
            {scanning ? "סורק..." : "סרוק עכשיו"}
          </button>
        </div>
      </div>

      {scan && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="panel p-3" data-testid="report-stat-scanned">
            <div className="mono text-lg font-bold">{scan.scanned}</div>
            <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">מניות נסרקו</div>
          </div>
          <div className="panel p-3" data-testid="report-stat-signals">
            <div className="mono text-lg font-bold text-[#FFB000]">{withSignal}</div>
            <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">עם איתות</div>
          </div>
          <div className="panel p-3" data-testid="report-stat-avg">
            <div className="mono text-lg font-bold">{avgScore}</div>
            <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">ציון ממוצע</div>
          </div>
          <div className="panel p-3" data-testid="report-stat-news">
            <div className="mono text-lg font-bold text-[#4FA6E8]">{withNews}</div>
            <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">עם חדשות (24ש')</div>
          </div>
        </div>
      )}

      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF]">
            דירוג הסריקה <span className="text-[#5B6470]">({results.length})</span>
          </h2>
          <div className="relative">
            <Search size={13} className="absolute top-1/2 -translate-y-1/2 start-2 text-[#5B6470]" />
            <input
              data-testid="report-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש טיקר"
              className="bg-[#12161C] border border-[#272A30] text-xs rounded-sm ps-7 pe-2 py-1.5 w-32 mono focus:outline-none focus:border-[#FFB000] placeholder:text-[#5B6470]"
            />
          </div>
        </div>
        <div className="panel overflow-x-auto">
          {!scan || results.length === 0 ? (
            <div className="p-8 text-center text-[#5B6470] text-sm" data-testid="report-empty">
              {scans.length === 0 ? "עדיין לא בוצעו סריקות - לחץ 'סרוק עכשיו'" : "אין תוצאות תואמות"}
            </div>
          ) : (
            <table className="w-full text-sm" data-testid="report-table">
              <thead>
                <tr className="text-[#5B6470] mono text-[10px] uppercase tracking-wider border-b border-[#272A30]">
                  <th className="text-start py-2 px-3 font-medium">#</th>
                  <th className="text-start py-2 px-3 font-medium">טיקר</th>
                  <th className="text-start py-2 px-3 font-medium">ציון</th>
                  <th className="text-start py-2 px-3 font-medium">מחיר</th>
                  <th className="text-start py-2 px-3 font-medium">גאפ</th>
                  <th className="text-start py-2 px-3 font-medium">נפח</th>
                  <th className="text-start py-2 px-3 font-medium">RSI</th>
                  <th className="text-start py-2 px-3 font-medium">ATR%</th>
                  <th className="text-start py-2 px-3 font-medium">SI%</th>
                  <th className="text-start py-2 px-3 font-medium">VWAP</th>
                  <th className="text-start py-2 px-3 font-medium">חדשות</th>
                  <th className="text-start py-2 px-3 font-medium">איתות</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, idx) => (
                  <tr key={r.ticker} data-testid={`report-row-${r.ticker}`} className="border-b border-[#272A30]/60 hover:bg-[#1A1F26] transition-colors">
                    <td className="py-2 px-3 mono text-xs text-[#5B6470]">{idx + 1}</td>
                    <td className="py-2 px-3 mono font-bold" dir="ltr">
                      <Link to={`/chart/${r.ticker}`} className="hover:text-[#FFB000] underline decoration-[#272A30] underline-offset-4 transition-colors">
                        {r.ticker}
                      </Link>
                    </td>
                    <td className="py-2 px-3"><ScoreBadge score={r.score} /></td>
                    <td className="py-2 px-3 mono" dir="ltr">${r.price?.toFixed(2)}</td>
                    <td className="py-2 px-3 mono" dir="ltr">
                      <span className={r.gap_pct >= 0 ? "text-[#00D9A3]" : "text-[#FF5C5C]"}>
                        {r.gap_pct >= 0 ? "+" : ""}{r.gap_pct}%
                      </span>
                    </td>
                    <td className="py-2 px-3 mono" dir="ltr">{r.vol_ratio}x</td>
                    <td className="py-2 px-3 mono">{r.rsi}</td>
                    <td className="py-2 px-3 mono">{r.atr_pct}</td>
                    <td className="py-2 px-3 mono">{r.si ?? 0}</td>
                    <td className="py-2 px-3 text-xs">
                      <span className={r.above_vwap ? "text-[#00D9A3]" : "text-[#FF5C5C]"}>{r.above_vwap ? "מעל" : "מתחת"}</span>
                    </td>
                    <td className="py-2 px-3">
                      {r.news_count > 0 ? (
                        <span title={r.news_title || ""} className="flex items-center gap-1 text-[#FFB000] text-xs mono cursor-help">
                          <Newspaper size={12} /> {r.news_count}
                        </span>
                      ) : (
                        <span className="text-[#5B6470] text-xs">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {r.signal ? (
                        <span
                          className={`inline-flex items-center gap-1 mono text-[11px] font-bold px-2 py-0.5 rounded-sm ${
                            r.signal.type === "buy" ? "bg-[#00D9A3]/15 text-[#00D9A3] border border-[#0A5C46]" : "bg-[#FF5C5C]/15 text-[#FF5C5C] border border-[#5C1F1F]"
                          }`}
                        >
                          {r.signal.type === "buy" ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                          {TYPE_LABELS[r.signal.type]} · {TIER_LABELS[r.signal.tier]}
                        </span>
                      ) : (
                        <span className="text-[#5B6470] text-xs">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
