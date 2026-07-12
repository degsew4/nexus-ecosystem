import { TIER_LABELS, TYPE_LABELS, STATUS_LABELS, SCAN_LABELS } from "@/lib/api";
import { Link } from "react-router-dom";
import { ArrowUp, ArrowDown, Check, XCircle, Ban, Newspaper } from "lucide-react";

export const TypeBadge = ({ type }) => (
  <span
    className={`inline-flex items-center gap-1 mono text-[11px] font-bold px-2 py-0.5 rounded-sm ${
      type === "buy" ? "bg-[#00D9A3] text-[#04342C]" : "bg-[#FF5C5C] text-[#4A1B0C]"
    }`}
  >
    {type === "buy" ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
    {TYPE_LABELS[type]}
  </span>
);

export const TierBadge = ({ tier }) => {
  const styles = {
    strong: "border border-[#00D9A3] bg-[#00D9A3]/15 text-[#00D9A3]",
    med: "border border-[#4FA6E8] bg-[#4FA6E8]/15 text-[#4FA6E8]",
    weak: "border border-[#272A30] text-[#9CA3AF]",
  };
  return <span className={`mono text-[11px] px-2 py-0.5 rounded-sm ${styles[tier]}`}>{TIER_LABELS[tier]}</span>;
};

export const StatusBadge = ({ status }) => {
  const styles = {
    active: "text-[#FFB000] border-[#8A6410]",
    executed: "text-[#4FA6E8] border-[#4FA6E8]/40",
    closed: "text-[#9CA3AF] border-[#272A30]",
    dismissed: "text-[#5B6470] border-[#272A30]",
  };
  return (
    <span className={`mono text-[11px] px-2 py-0.5 rounded-sm border ${styles[status]}`}>{STATUS_LABELS[status]}</span>
  );
};

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString("he-IL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

export const SignalsTable = ({ signals, onExecute, onClose, onDismiss, showActions = true, showPnl = false }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm" data-testid="signals-table">
      <thead>
        <tr className="text-[#5B6470] mono text-[10px] uppercase tracking-wider border-b border-[#272A30]">
          <th className="text-start py-2 px-3 font-medium">טיקר</th>
          <th className="text-start py-2 px-3 font-medium">איתות</th>
          <th className="text-start py-2 px-3 font-medium">עוצמה</th>
          <th className="text-start py-2 px-3 font-medium">מחיר</th>
          <th className="text-start py-2 px-3 font-medium">ציון</th>
          <th className="text-start py-2 px-3 font-medium hidden lg:table-cell">סיבה</th>
          <th className="text-start py-2 px-3 font-medium">סריקה</th>
          <th className="text-start py-2 px-3 font-medium">זמן</th>
          <th className="text-start py-2 px-3 font-medium">סטטוס</th>
          {showPnl && <th className="text-start py-2 px-3 font-medium">P&L</th>}
          {showActions && <th className="text-start py-2 px-3 font-medium">פעולות</th>}
        </tr>
      </thead>
      <tbody>
        {signals.map((s) => (
          <tr
            key={s.id}
            data-testid={`signal-row-${s.ticker}-${s.type}`}
            className="border-b border-[#272A30]/60 hover:bg-[#1A1F26] transition-colors row-in"
          >
            <td className="py-2 px-3 mono font-bold" dir="ltr">
              <Link
                to={`/chart/${s.ticker}`}
                data-testid={`ticker-link-${s.id}`}
                className="hover:text-[#FFB000] underline decoration-[#272A30] underline-offset-4 transition-colors"
              >
                {s.ticker}
              </Link>
            </td>
            <td className="py-2 px-3"><TypeBadge type={s.type} /></td>
            <td className="py-2 px-3"><TierBadge tier={s.tier} /></td>
            <td className="py-2 px-3 mono" dir="ltr">${s.price?.toFixed(2)}</td>
            <td className="py-2 px-3">
              <span
                className={`mono font-bold ${s.score >= 70 ? "text-[#00D9A3]" : s.score >= 40 ? "text-[#FFB000]" : "text-[#5B6470]"}`}
              >
                {s.score}
              </span>
            </td>
            <td className="py-2 px-3 text-xs text-[#9CA3AF] hidden lg:table-cell max-w-[260px]">
              <span className="flex items-center gap-1.5">
                {s.news_title && (
                  <span title={s.news_title} data-testid={`news-icon-${s.id}`} className="text-[#FFB000] shrink-0 cursor-help">
                    <Newspaper size={12} />
                  </span>
                )}
                {s.reason}
              </span>
            </td>
            <td className="py-2 px-3 text-xs text-[#9CA3AF]">{SCAN_LABELS[s.scan_type] || s.scan_type}</td>
            <td className="py-2 px-3 mono text-xs text-[#9CA3AF]" dir="ltr">{fmtDate(s.created_at)}</td>
            <td className="py-2 px-3"><StatusBadge status={s.status} /></td>
            {showPnl && (
              <td className="py-2 px-3 mono font-semibold" dir="ltr">
                {s.pnl_pct != null ? (
                  <span className={s.pnl_pct >= 0 ? "text-[#00D9A3]" : "text-[#FF5C5C]"}>
                    {s.pnl_pct >= 0 ? "+" : ""}
                    {s.pnl_pct}%
                  </span>
                ) : (
                  "—"
                )}
              </td>
            )}
            {showActions && (
              <td className="py-2 px-3">
                <div className="flex items-center gap-1.5">
                  {s.status === "active" && (
                    <>
                      <button
                        data-testid={`execute-signal-${s.id}`}
                        onClick={() => onExecute(s)}
                        title="סמן כבוצע"
                        className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-sm bg-[#FFB000] text-[#0A0C0F] font-semibold hover:bg-[#FFC233] transition-colors"
                      >
                        <Check size={11} /> בוצע
                      </button>
                      <button
                        data-testid={`dismiss-signal-${s.id}`}
                        onClick={() => onDismiss(s)}
                        title="בטל איתות"
                        className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-sm border border-[#272A30] text-[#9CA3AF] hover:text-[#FF5C5C] hover:border-[#FF5C5C]/50 transition-colors"
                      >
                        <Ban size={11} />
                      </button>
                    </>
                  )}
                  {s.status === "executed" && (
                    <button
                      data-testid={`close-signal-${s.id}`}
                      onClick={() => onClose(s)}
                      title="סגור פוזיציה במחיר נוכחי"
                      className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-sm border border-[#4FA6E8]/50 text-[#4FA6E8] hover:bg-[#4FA6E8]/10 transition-colors"
                    >
                      <XCircle size={11} /> סגור פוזיציה
                    </button>
                  )}
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
