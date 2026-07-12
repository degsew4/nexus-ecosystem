import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FlaskConical, Play, Award } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from "recharts";
import { api, TIER_LABELS } from "@/lib/api";

const TIER_COLORS = { strong: "#00D9A3", med: "#4FA6E8", weak: "#8A94A0" };

const Pnl = ({ v, suffix = "%" }) => (
  <span className={`mono font-semibold ${v > 0 ? "text-[#00D9A3]" : v < 0 ? "text-[#FF5C5C]" : "text-[#9CA3AF]"}`} dir="ltr">
    {v > 0 ? "+" : ""}{v}{suffix}
  </span>
);

const TierCard = ({ tier, stats }) => (
  <div className="panel p-4" data-testid={`bt-tier-card-${tier}`} style={{ borderTopColor: TIER_COLORS[tier], borderTopWidth: 2 }}>
    <div className="flex items-center justify-between">
      <span className="mono text-xs font-bold" style={{ color: TIER_COLORS[tier] }}>
        {TIER_LABELS[tier]}
      </span>
      <span className="mono text-[10px] text-[#5B6470]">{stats.trades} עסקאות</span>
    </div>
    <div className="grid grid-cols-3 gap-2 mt-3 text-center">
      <div>
        <div className="mono text-sm font-bold">{stats.win_rate}%</div>
        <div className="text-[9px] mono uppercase text-[#5B6470]">Win Rate</div>
      </div>
      <div>
        <div className="text-sm"><Pnl v={stats.avg_pnl} /></div>
        <div className="text-[9px] mono uppercase text-[#5B6470]">ממוצע/עסקה</div>
      </div>
      <div>
        <div className="text-sm"><Pnl v={stats.total_pnl} /></div>
        <div className="text-[9px] mono uppercase text-[#5B6470]">מצטבר</div>
      </div>
    </div>
  </div>
);

export default function Backtest() {
  const [watchlist, setWatchlist] = useState([]);
  const [ticker, setTicker] = useState("");
  const [days, setDays] = useState(30);
  const [horizon, setHorizon] = useState(12);
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [slippage, setSlippage] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.watchlist().then(setWatchlist).catch(() => {});
  }, []);

  const run = async () => {
    setRunning(true);
    try {
      const data = await api.backtest({
        days,
        horizon,
        ...(ticker ? { ticker } : {}),
        ...(Number(sl) > 0 ? { sl: Number(sl) } : {}),
        ...(Number(tp) > 0 ? { tp: Number(tp) } : {}),
        ...(Number(slippage) > 0 ? { slippage: Number(slippage) } : {}),
      });
      setResult(data);
      toast.success(`Backtest הושלם: ${data.overall.all.trades} עסקאות על ${data.tickers} מניות`);
    } catch (err) {
      setResult(null);
      toast.error(err.response?.data?.detail || "ה-Backtest נכשל");
    } finally {
      setRunning(false);
    }
  };

  const adopt = async () => {
    const best = result?.overall?.best_tier;
    if (!best) return;
    try {
      await api.saveSettings({ min_tier: best });
      toast.success(`עודכן: הסורק ייצור התראות רק מאיתותים בעוצמת "${TIER_LABELS[best]}" ומעלה`);
    } catch {
      toast.error("העדכון נכשל");
    }
  };

  const selectCls =
    "bg-[#12161C] border border-[#272A30] text-[#F3F4F6] text-xs rounded-sm px-2 py-2 mono focus:outline-none focus:border-[#FFB000]";

  const chartData = result
    ? ["strong", "med", "weak"].map((t) => ({
        name: TIER_LABELS[t],
        tier: t,
        avg_pnl: result.overall.tiers[t].avg_pnl,
      }))
    : [];

  return (
    <div className="p-4 md:p-6 space-y-6" data-testid="backtest-page">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Backtest היסטורי</h1>
        <p className="text-xs text-[#5B6470] mt-0.5">
          מריץ את אלגוריתם SSL Hybrid על היסטוריית נרות 5 דק׳ - כניסה במחיר האיתות, יציאה ב-Stop-Loss / Take-Profit או אחרי X נרות. סימולציה, לא הבטחת תשואה.
        </p>
      </div>

      <div className="panel p-4 flex items-end gap-3 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] mono uppercase text-[#5B6470]">מניה</label>
          <select data-testid="bt-ticker-select" value={ticker} onChange={(e) => setTicker(e.target.value)} className={selectCls}>
            <option value="">כל רשימת המעקב</option>
            {watchlist.map((w) => (
              <option key={w.ticker} value={w.ticker}>{w.ticker}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] mono uppercase text-[#5B6470]">תקופה</label>
          <select data-testid="bt-days-select" value={days} onChange={(e) => setDays(Number(e.target.value))} className={selectCls}>
            <option value={7}>7 ימים</option>
            <option value={14}>14 ימים</option>
            <option value={30}>30 ימים</option>
            <option value={59}>59 ימים (מקסימום)</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] mono uppercase text-[#5B6470]">משך החזקה</label>
          <select data-testid="bt-horizon-select" value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className={selectCls}>
            <option value={6}>30 דקות (6 נרות)</option>
            <option value={12}>שעה (12 נרות)</option>
            <option value={24}>שעתיים (24 נרות)</option>
            <option value={78}>יום מסחר (78 נרות)</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] mono uppercase text-[#5B6470]">Stop-Loss %</label>
          <input
            data-testid="bt-sl-input"
            type="number"
            min="0"
            max="50"
            step="0.5"
            value={sl}
            onChange={(e) => setSl(e.target.value)}
            placeholder="כבוי"
            className="bg-[#12161C] border border-[#272A30] text-xs rounded-sm px-2 py-2 w-20 mono focus:outline-none focus:border-[#FF5C5C] placeholder:text-[#5B6470]"
            dir="ltr"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] mono uppercase text-[#5B6470]">Take-Profit %</label>
          <input
            data-testid="bt-tp-input"
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={tp}
            onChange={(e) => setTp(e.target.value)}
            placeholder="כבוי"
            className="bg-[#12161C] border border-[#272A30] text-xs rounded-sm px-2 py-2 w-20 mono focus:outline-none focus:border-[#00D9A3] placeholder:text-[#5B6470]"
            dir="ltr"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] mono uppercase text-[#5B6470]">Slippage %</label>
          <input
            data-testid="bt-slippage-input"
            type="number"
            min="0"
            max="5"
            step="0.05"
            value={slippage}
            onChange={(e) => setSlippage(e.target.value)}
            placeholder="0"
            className="bg-[#12161C] border border-[#272A30] text-xs rounded-sm px-2 py-2 w-20 mono focus:outline-none focus:border-[#FFB000] placeholder:text-[#5B6470]"
            dir="ltr"
          />
        </div>
        <button
          data-testid="run-backtest-btn"
          onClick={run}
          disabled={running}
          className="flex items-center gap-2 bg-[#FFB000] text-[#0A0C0F] font-bold text-sm px-4 py-2 rounded-sm hover:bg-[#FFC233] disabled:opacity-60 transition-colors"
        >
          {running ? <FlaskConical size={15} className="animate-pulse" /> : <Play size={15} />}
          {running ? "מריץ..." : "הרץ Backtest"}
        </button>
      </div>

      {running && !result && <div className="panel h-64 animate-pulse" />}

      {result && (
        <>
          <section>
            <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF] mb-3">
              ביצועים לפי עוצמת איתות <span className="text-[#5B6470]">({result.overall.all.trades} עסקאות · {result.days} ימים · אופק {result.horizon_bars} נרות)</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {["strong", "med", "weak"].map((t) => (
                <TierCard key={t} tier={t} stats={result.overall.tiers[t]} />
              ))}
            </div>
          </section>

          {result.overall.best_tier && (
            <div className="panel p-4 flex items-center justify-between flex-wrap gap-3" data-testid="bt-recommendation">
              <div className="flex items-center gap-3">
                <Award size={20} style={{ color: TIER_COLORS[result.overall.best_tier] }} />
                <div>
                  <div className="text-sm font-semibold">
                    העוצמה הרווחית ביותר בבדיקה:{" "}
                    <span className="mono" style={{ color: TIER_COLORS[result.overall.best_tier] }}>
                      {TIER_LABELS[result.overall.best_tier]}
                    </span>{" "}
                    <span className="text-[#9CA3AF] text-xs">
                      (<Pnl v={result.overall.tiers[result.overall.best_tier].total_pnl} /> מצטבר ·{" "}
                      {result.overall.tiers[result.overall.best_tier].win_rate}% win ·{" "}
                      {result.overall.tiers[result.overall.best_tier].trades} עסקאות)
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5B6470] mt-0.5">
                    אימוץ יגדיר שהסורק ייצור התראות רק מאיתותים בעוצמה זו ומעלה (ניתן לשינוי במסך ההגדרות)
                  </div>
                </div>
              </div>
              <button
                data-testid="adopt-settings-btn"
                onClick={adopt}
                className="flex items-center gap-2 bg-[#FFB000] text-[#0A0C0F] font-bold text-sm px-4 py-2 rounded-sm hover:bg-[#FFC233] transition-colors"
              >
                <Award size={14} /> אמץ כהגדרת מינימום
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="panel p-4">
              <h3 className="mono text-[10px] uppercase tracking-wider text-[#5B6470] mb-3">P&L ממוצע לעסקה לפי עוצמה</h3>
              <div className="h-48" dir="ltr" data-testid="bt-tier-chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                  <BarChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fill: "#9CA3AF", fontSize: 11, fontFamily: "Heebo" }} axisLine={{ stroke: "#272A30" }} tickLine={false} />
                    <YAxis tick={{ fill: "#5B6470", fontSize: 10, fontFamily: "IBM Plex Mono" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "#1A1F26" }}
                      contentStyle={{ background: "#12161C", border: "1px solid #272A30", borderRadius: 4, fontSize: 12 }}
                      formatter={(v) => [`${v}%`, "ממוצע"]}
                    />
                    <ReferenceLine y={0} stroke="#272A30" />
                    <Bar dataKey="avg_pnl" radius={[3, 3, 0, 0]}>
                      {chartData.map((d) => (
                        <Cell key={d.tier} fill={TIER_COLORS[d.tier]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="panel p-4">
              <h3 className="mono text-[10px] uppercase tracking-wider text-[#5B6470] mb-3">לפי כיוון</h3>
              <div className="space-y-3">
                {["buy", "sell"].map((ty) => {
                  const s = result.overall.types[ty];
                  return (
                    <div key={ty} className="flex items-center justify-between border border-[#272A30] rounded-sm px-3 py-2.5" data-testid={`bt-type-${ty}`}>
                      <span className={`mono text-xs font-bold ${ty === "buy" ? "text-[#00D9A3]" : "text-[#FF5C5C]"}`}>
                        {ty === "buy" ? "▲ קנייה" : "▼ מכירה"}
                      </span>
                      <div className="flex items-center gap-5 text-xs">
                        <span className="mono text-[#9CA3AF]">{s.trades} עסקאות</span>
                        <span className="mono">{s.win_rate}% win</span>
                        <Pnl v={s.avg_pnl} />
                      </div>
                    </div>
                  );
                })}
                {(result.sl_pct > 0 || result.tp_pct > 0) && (
                  <div className="border border-[#272A30] rounded-sm px-3 py-2.5" data-testid="bt-exit-breakdown">
                    <div className="mono text-[10px] uppercase tracking-wider text-[#5B6470] mb-2">
                      יציאות (SL {result.sl_pct > 0 ? `${result.sl_pct}%` : "כבוי"} · TP {result.tp_pct > 0 ? `${result.tp_pct}%` : "כבוי"})
                    </div>
                    <div className="flex items-center gap-5 text-xs mono">
                      <span className="text-[#FF5C5C]">Stop-Loss: {result.overall.all.sl_exits}</span>
                      <span className="text-[#00D9A3]">Take-Profit: {result.overall.all.tp_exits}</span>
                      <span className="text-[#9CA3AF]">זמן: {result.overall.all.time_exits}</span>
                    </div>
                  </div>
                )}
                <p className="text-[11px] text-[#5B6470] leading-relaxed pt-1">
                  ה-P&L מחושב מול מחירי סגירה אמיתיים (לא Heikin-Ashi), עם Cooldown בין עסקאות כמו בקוד המקורי.
                  {result.sl_pct > 0 || result.tp_pct > 0
                    ? " יציאה: SL/TP לפי High/Low של כל נר (SL קודם ל-TP באותו נר - שמרני), אחרת יציאת זמן."
                    : " יציאה: אחרי משך ההחזקה שנבחר."}
                  {result.slippage_pct > 0 && ` Slippage של ${result.slippage_pct}% הוחל על הכניסה והיציאה (נגד העסקה).`}
                </p>
              </div>
            </section>
          </div>

          <section>
            <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF] mb-3">פירוט לפי מניה</h2>
            <div className="panel overflow-x-auto">
              <table className="w-full text-sm" data-testid="bt-ticker-table">
                <thead>
                  <tr className="text-[#5B6470] mono text-[10px] uppercase tracking-wider border-b border-[#272A30]">
                    <th className="text-start py-2 px-3 font-medium">טיקר</th>
                    <th className="text-start py-2 px-3 font-medium">עסקאות</th>
                    <th className="text-start py-2 px-3 font-medium">Win Rate</th>
                    <th className="text-start py-2 px-3 font-medium">P&L מצטבר</th>
                    <th className="text-start py-2 px-3 font-medium">חזק</th>
                    <th className="text-start py-2 px-3 font-medium">בינוני</th>
                    <th className="text-start py-2 px-3 font-medium">חלש</th>
                    <th className="text-start py-2 px-3 font-medium">עוצמה מנצחת</th>
                  </tr>
                </thead>
                <tbody>
                  {result.by_ticker.map((r) => (
                    <tr key={r.ticker} data-testid={`bt-row-${r.ticker}`} className="border-b border-[#272A30]/60 hover:bg-[#1A1F26] transition-colors">
                      <td className="py-2 px-3 mono font-bold" dir="ltr">{r.ticker}</td>
                      <td className="py-2 px-3 mono">{r.total.trades}</td>
                      <td className="py-2 px-3 mono">{r.total.win_rate}%</td>
                      <td className="py-2 px-3"><Pnl v={r.total.total_pnl} /></td>
                      {["strong", "med", "weak"].map((t) => (
                        <td key={t} className="py-2 px-3 text-xs">
                          {r.tiers[t].trades > 0 ? (
                            <span className="mono">
                              <Pnl v={r.tiers[t].total_pnl} /> <span className="text-[#5B6470]">({r.tiers[t].trades})</span>
                            </span>
                          ) : (
                            <span className="text-[#5B6470]">—</span>
                          )}
                        </td>
                      ))}
                      <td className="py-2 px-3">
                        {r.best_tier ? (
                          <span className="mono text-[11px] px-2 py-0.5 rounded-sm border" style={{ color: TIER_COLORS[r.best_tier], borderColor: TIER_COLORS[r.best_tier] + "66", background: TIER_COLORS[r.best_tier] + "1a" }}>
                            {TIER_LABELS[r.best_tier]}
                          </span>
                        ) : (
                          <span className="text-[#5B6470]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {!result && !running && (
        <div className="panel p-10 text-center text-[#5B6470] text-sm" data-testid="bt-empty">
          בחר פרמטרים ולחץ "הרץ Backtest" כדי לבדוק איזו עוצמת איתות באמת מרוויחה
        </div>
      )}
    </div>
  );
}
