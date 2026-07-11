import { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { api, TIER_LABELS, TYPE_LABELS } from "@/lib/api";
import { SSLChart } from "@/components/SSLChart";

const Check = ({ id, label, dot, checked, onChange }) => (
  <label className="flex items-center gap-1.5 text-xs text-[#9CA3AF] cursor-pointer">
    <input type="checkbox" data-testid={id} checked={checked} onChange={onChange} className="accent-[#FFB000] w-3.5 h-3.5" />
    <span className="w-2 h-2 rounded-full" style={{ background: dot }} />
    {label}
  </label>
);

const Swatch = ({ color, label }) => (
  <span className="flex items-center gap-1.5 text-[11px] text-[#5B6470]">
    <span className="inline-block w-3.5 h-[3px] rounded-sm" style={{ background: color }} />
    {label}
  </span>
);

export default function ChartPage() {
  const { ticker } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showWeak, setShowWeak] = useState(true);
  const [showMed, setShowMed] = useState(true);
  const [showStrong, setShowStrong] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api.chart(ticker)
      .then(setData)
      .catch((err) => toast.error(err.response?.data?.detail || "טעינת הגרף נכשלה"))
      .finally(() => setLoading(false));
  }, [ticker]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const sigs = data?.signals || [];
  const buys = sigs.filter((s) => s.type === "buy").length;
  const sells = sigs.filter((s) => s.type === "sell").length;
  const strong = sigs.filter((s) => s.tier === "strong").length;
  const last = sigs[sigs.length - 1];
  const lastPrice = data?.candles?.[data.candles.length - 1]?.close;

  return (
    <div className="p-4 md:p-6 space-y-4" data-testid="chart-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            data-testid="back-to-dashboard"
            className="flex items-center gap-1 text-xs text-[#9CA3AF] hover:text-[#FFB000] border border-[#272A30] rounded-sm px-2.5 py-1.5 transition-colors"
          >
            <ArrowRight size={13} /> חזרה
          </Link>
          <div>
            <h1 className="mono text-2xl font-black" dir="ltr">
              {ticker?.toUpperCase()}
              {lastPrice != null && <span className="text-[#9CA3AF] text-base font-semibold ms-3">${lastPrice.toFixed(2)}</span>}
            </h1>
            <p className="text-xs text-[#5B6470]">SSL Hybrid · נרות Heikin-Ashi 5 דק׳ · 5 ימים אחרונים · לא תחזית ולא הבטחת רווח</p>
          </div>
        </div>
        <button
          data-testid="refresh-chart-btn"
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 border border-[#272A30] text-[#9CA3AF] text-sm px-3 py-1.5 rounded-sm hover:text-[#FFB000] hover:border-[#8A6410] disabled:opacity-60 transition-colors"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> רענן
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="panel p-3" data-testid="chart-stat-buys">
          <div className="mono text-lg font-bold text-[#00D9A3]">{buys}</div>
          <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">איתותי קנייה</div>
        </div>
        <div className="panel p-3" data-testid="chart-stat-sells">
          <div className="mono text-lg font-bold text-[#FF5C5C]">{sells}</div>
          <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">איתותי מכירה</div>
        </div>
        <div className="panel p-3" data-testid="chart-stat-strong">
          <div className="mono text-lg font-bold">{strong}</div>
          <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">איתותים חזקים</div>
        </div>
        <div className="panel p-3" data-testid="chart-stat-last">
          <div className={`mono text-sm font-bold ${last?.type === "buy" ? "text-[#00D9A3]" : last?.type === "sell" ? "text-[#FF5C5C]" : ""}`}>
            {last ? `${TYPE_LABELS[last.type]} · ${TIER_LABELS[last.tier]}` : "אין"}
          </div>
          <div className="text-[10px] mono uppercase tracking-wider text-[#5B6470]">איתות אחרון</div>
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <Check id="chart-show-weak" label="חלש - חציית Baseline" dot="#8A94A0" checked={showWeak} onChange={(e) => setShowWeak(e.target.checked)} />
        <Check id="chart-show-med" label="בינוני - היפוך SSL1" dot="#4FA6E8" checked={showMed} onChange={(e) => setShowMed(e.target.checked)} />
        <Check id="chart-show-strong" label="חזק - אישור מלא + ATR" dot="#00D9A3" checked={showStrong} onChange={(e) => setShowStrong(e.target.checked)} />
      </div>

      {loading && !data ? (
        <div className="panel h-[460px] animate-pulse" />
      ) : data ? (
        <SSLChart
          candles={data.candles}
          series={data.series}
          signals={data.signals}
          showWeak={showWeak}
          showMed={showMed}
          showStrong={showStrong}
        />
      ) : (
        <div className="panel p-10 text-center text-[#5B6470] text-sm">אין נתונים להצגה</div>
      )}

      <div className="flex items-center gap-5 flex-wrap pt-1">
        <Swatch color="#FFB000" label="Baseline (HMA) + ATR channel" />
        <Swatch color="#4FA6E8" label="SSL1 channel (SMA)" />
        <Swatch color="#B98CE8" label="SSL2 (JMA approx.)" />
        <Swatch color="#C8CDD4" label="Exit line (HMA)" />
      </div>
    </div>
  );
}
