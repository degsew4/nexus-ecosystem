import { AreaChart, Area, ResponsiveContainer, YAxis } from "recharts";
import { X } from "lucide-react";

export const StockCard = ({ stock, onRemove, onOpen }) => {
  const up = stock.change_pct >= 0;
  const color = up ? "#00D9A3" : "#FF5C5C";
  const data = (stock.sparkline || []).map((v, i) => ({ i, v }));
  return (
    <div
      data-testid={`stock-card-${stock.ticker}`}
      onClick={() => onOpen && onOpen(stock.ticker)}
      className="panel p-3 group relative hover:bg-[#1A1F26] hover:border-[#8A6410] transition-colors cursor-pointer"
    >
      <button
        data-testid={`remove-ticker-${stock.ticker}`}
        onClick={(e) => {
          e.stopPropagation();
          onRemove(stock.ticker);
        }}
        className="absolute top-2 start-2 text-[#5B6470] hover:text-[#FF5C5C] opacity-0 group-hover:opacity-100 transition-opacity"
        aria-label={`הסר ${stock.ticker}`}
      >
        <X size={13} />
      </button>
      <div className="flex items-start justify-between" dir="ltr">
        <span className="mono font-bold text-sm text-[#F3F4F6]">{stock.ticker}</span>
        <span className={`mono text-xs font-semibold ${up ? "text-[#00D9A3]" : "text-[#FF5C5C]"}`}>
          {up ? "+" : ""}
          {stock.change_pct}%
        </span>
      </div>
      <div className="mono text-lg font-semibold mt-0.5" dir="ltr">
        ${stock.price?.toFixed(2)}
      </div>
      <div className="h-9 mt-1" dir="ltr">
        {data.length > 1 && (
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
            <AreaChart data={data} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}>
              <defs>
                <linearGradient id={`g-${stock.ticker}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <YAxis domain={["dataMin", "dataMax"]} hide />
              <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.2} fill={`url(#g-${stock.ticker})`} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};
