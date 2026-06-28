export function confidenceClass(c) {
  if (c >= 85) return "text-[hsl(var(--success))] border-[hsl(var(--success))]/30 bg-[hsl(var(--success))]/10";
  if (c >= 60) return "text-[hsl(43_74%_38%)] border-[hsl(43_74%_38%)]/30 bg-[hsl(43_74%_49%)]/10";
  return "text-destructive border-destructive/30 bg-destructive/10";
}

export function fmtNumber(n) {
  return new Intl.NumberFormat("en-US").format(n || 0);
}

export function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

export function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export function fmtMs(ms) {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
