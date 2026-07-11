import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { SignalsTable } from "@/components/SignalsTable";

const StatTile = ({ label, value, color, testId }) => (
  <div className="panel p-4" data-testid={testId}>
    <div className="mono text-xl font-bold" style={{ color: color || "#F3F4F6" }} dir="ltr">
      {value}
    </div>
    <div className="text-[10px] mono uppercase tracking-[0.12em] text-[#5B6470] mt-1">{label}</div>
  </div>
);

export default function History() {
  const [stats, setStats] = useState(null);
  const [signals, setSignals] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const load = useCallback(() => {
    api.stats().then(setStats).catch(() => {});
    api.signals({ limit: 500 }).then(setSignals).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);

  const doAction = async (fn, s, msg) => {
    try {
      await fn(s.id);
      toast.success(msg);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "הפעולה נכשלה");
    }
  };

  const filtered = signals.filter(
    (s) => (!statusFilter || s.status === statusFilter) && (!typeFilter || s.type === typeFilter)
  );

  const selectCls =
    "bg-[#12161C] border border-[#272A30] text-[#F3F4F6] text-xs rounded-sm px-2 py-1.5 mono focus:outline-none focus:border-[#FFB000]";

  return (
    <div className="p-4 md:p-6 space-y-6" data-testid="history-page">
      <div>
        <h1 className="text-2xl font-black tracking-tight">היסטוריה וביצועים</h1>
        <p className="text-xs text-[#5B6470] mt-0.5">P&L סימולטיבי - מחושב לפי מחיר הכניסה (בוצע) מול מחיר הסגירה</p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <StatTile label="סה״כ איתותים" value={stats.total_signals} testId="stat-total" />
          <StatTile label="פעילים" value={stats.active} color="#FFB000" testId="stat-active" />
          <StatTile label="בוצעו" value={stats.executed} color="#4FA6E8" testId="stat-executed" />
          <StatTile label="נסגרו" value={stats.closed} testId="stat-closed" />
          <StatTile label="Win Rate" value={`${stats.win_rate}%`} color={stats.win_rate >= 50 ? "#00D9A3" : "#FF5C5C"} testId="stat-winrate" />
          <StatTile
            label="P&L מצטבר"
            value={`${stats.total_pnl_pct >= 0 ? "+" : ""}${stats.total_pnl_pct}%`}
            color={stats.total_pnl_pct >= 0 ? "#00D9A3" : "#FF5C5C"}
            testId="stat-pnl"
          />
          <StatTile label="איתותי קנייה" value={stats.buy_count} color="#00D9A3" testId="stat-buys" />
          <StatTile label="איתותי מכירה" value={stats.sell_count} color="#FF5C5C" testId="stat-sells" />
        </div>
      )}

      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF]">
            כל האיתותים <span className="text-[#5B6470]">({filtered.length})</span>
          </h2>
          <div className="flex items-center gap-2">
            <select data-testid="history-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectCls}>
              <option value="">כל הסטטוסים</option>
              <option value="active">פעיל</option>
              <option value="executed">בוצע</option>
              <option value="closed">סגור</option>
              <option value="dismissed">בוטל</option>
            </select>
            <select data-testid="history-type-filter" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={selectCls}>
              <option value="">הכל</option>
              <option value="buy">קנייה</option>
              <option value="sell">מכירה</option>
            </select>
          </div>
        </div>
        <div className="panel">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-[#5B6470] text-sm" data-testid="empty-history">
              אין איתותים בהיסטוריה עדיין
            </div>
          ) : (
            <SignalsTable
              signals={filtered}
              showPnl
              onExecute={(s) => doAction(api.executeSignal, s, `${s.ticker} סומן כבוצע`)}
              onClose={(s) => doAction(api.closeSignal, s, `הפוזיציה ב-${s.ticker} נסגרה`)}
              onDismiss={(s) => doAction(api.dismissSignal, s, `האיתות בוטל`)}
            />
          )}
        </div>
      </section>
    </div>
  );
}
