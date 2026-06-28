import { cn } from "@/lib/utils";
import { confidenceClass } from "@/lib/format";

export function ConfidenceBadge({ value, className }) {
  return (
    <span
      data-testid="confidence-badge"
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 text-xs font-mono-data border rounded-none",
        confidenceClass(value),
        className
      )}
    >
      {value}% conf
    </span>
  );
}

export function StatusBadge({ status }) {
  const ok = status === "completed";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-mono-data border rounded-none uppercase tracking-wide",
        ok
          ? "text-[hsl(var(--success))] border-[hsl(var(--success))]/30 bg-[hsl(var(--success))]/10"
          : "text-destructive border-destructive/30 bg-destructive/10"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-[hsl(var(--success))]" : "bg-destructive")} />
      {status}
    </span>
  );
}
