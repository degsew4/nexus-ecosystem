import { useEffect, useRef } from "react";

const num = (v) => (v == null ? NaN : v);

export const SSLChart = ({ candles, series, signals, showWeak, showMed, showStrong }) => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !candles?.length) return;
    const n = candles.length;
    const candleW = 8;
    const gap = 3;
    const padTop = 20, padBottom = 26, padLeft = 54, padRight = 15;
    const chartW = Math.max(600, padLeft + n * (candleW + gap) + padRight);
    const chartH = 440;
    canvas.width = chartW;
    canvas.height = chartH;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, chartW, chartH);

    let minP = Infinity, maxP = -Infinity;
    candles.forEach((c, i) => {
      minP = Math.min(minP, c.low, isNaN(num(series.baseline_lower[i])) ? Infinity : series.baseline_lower[i], isNaN(num(series.ssl_down[i])) ? Infinity : series.ssl_down[i]);
      maxP = Math.max(maxP, c.high, isNaN(num(series.baseline_upper[i])) ? -Infinity : series.baseline_upper[i], isNaN(num(series.ssl_up[i])) ? -Infinity : series.ssl_up[i]);
    });
    if (!isFinite(minP) || !isFinite(maxP)) { minP = 0; maxP = 1; }
    const pad = (maxP - minP) * 0.08 || 1;
    minP -= pad; maxP += pad;

    const yPos = (p) => padTop + ((maxP - p) / (maxP - minP)) * (chartH - padTop - padBottom);
    const xPos = (i) => padLeft + i * (candleW + gap);

    ctx.strokeStyle = "#232A33";
    ctx.lineWidth = 1;
    ctx.font = "10px IBM Plex Mono";
    ctx.fillStyle = "#5B6470";
    for (let g = 0; g <= 5; g++) {
      const price = minP + ((maxP - minP) * g) / 5;
      const y = yPos(price);
      ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(chartW - padRight, y); ctx.stroke();
      ctx.fillText(price.toFixed(2), 4, y + 3);
    }
    const step = Math.max(1, Math.floor(n / Math.floor(chartW / 90)));
    for (let i = 0; i < n; i += step) {
      const t = candles[i].time;
      const label = t ? new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
      ctx.fillText(label, xPos(i), chartH - 8);
    }

    const drawLine = (arr, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 1.5;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < n; i++) {
        const v = num(arr[i]);
        if (isNaN(v)) continue;
        const x = xPos(i) + candleW / 2, y = yPos(v);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    drawLine(series.ssl2_up, "rgba(185,140,232,0.55)", 1.3);
    drawLine(series.ssl2_down, "rgba(185,140,232,0.55)", 1.3);
    drawLine(series.ssl_up, "#4FA6E8", 1.3);
    drawLine(series.ssl_down, "#4FA6E8", 1.3);

    ctx.fillStyle = "rgba(255,176,0,0.08)";
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const v = num(series.baseline_upper[i]);
      if (isNaN(v)) continue;
      const x = xPos(i) + candleW / 2;
      if (!started) { ctx.moveTo(x, yPos(v)); started = true; } else ctx.lineTo(x, yPos(v));
    }
    for (let i = n - 1; i >= 0; i--) {
      const v = num(series.baseline_lower[i]);
      if (isNaN(v)) continue;
      ctx.lineTo(xPos(i) + candleW / 2, yPos(v));
    }
    ctx.closePath();
    ctx.fill();

    drawLine(series.exit_line, "rgba(200,205,212,0.5)", 1.2);
    drawLine(series.baseline, "#FFB000", 1.8);

    candles.forEach((c, i) => {
      const x = xPos(i);
      const isUp = c.close >= c.open;
      const col = isUp ? "#00D9A3" : "#FF5C5C";
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      const xc = x + candleW / 2;
      ctx.beginPath(); ctx.moveTo(xc, yPos(c.high)); ctx.lineTo(xc, yPos(c.low)); ctx.stroke();
      const yO = yPos(c.open), yC = yPos(c.close);
      ctx.fillRect(x, Math.min(yO, yC), candleW, Math.max(1, Math.abs(yC - yO)));
    });

    signals.forEach((sig) => {
      if (sig.tier === "weak" && !showWeak) return;
      if (sig.tier === "med" && !showMed) return;
      if (sig.tier === "strong" && !showStrong) return;
      const i = sig.index;
      if (i < 0 || i >= n) return;
      const x = xPos(i) + candleW / 2;
      const color = sig.tier === "strong" ? "#00D9A3" : sig.tier === "med" ? "#4FA6E8" : "#8A94A0";
      const size = sig.tier === "strong" ? 7 : sig.tier === "med" ? 6 : 5;
      ctx.fillStyle = color;
      if (sig.type === "buy") {
        const y = yPos(candles[i].low) + 10;
        ctx.beginPath(); ctx.moveTo(x, y + size); ctx.lineTo(x - size, y); ctx.lineTo(x + size, y); ctx.closePath(); ctx.fill();
      } else {
        const y = yPos(candles[i].high) - 10;
        ctx.beginPath(); ctx.moveTo(x, y - size); ctx.lineTo(x - size, y); ctx.lineTo(x + size, y); ctx.closePath(); ctx.fill();
      }
    });

    const cont = containerRef.current;
    if (cont) cont.scrollLeft = chartW;
  }, [candles, series, signals, showWeak, showMed, showStrong]);

  return (
    <div ref={containerRef} className="overflow-x-auto panel p-2" dir="ltr" data-testid="ssl-chart-container">
      <canvas ref={canvasRef} className="block" />
    </div>
  );
};
