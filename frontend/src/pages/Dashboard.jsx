import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";
import { FileText, Type, Hash, Gauge, ArrowUpRight } from "lucide-react";
import { getStats } from "@/lib/api";
import { fmtNumber, fmtDate, fmtTime } from "@/lib/format";
import { ConfidenceBadge, StatusBadge } from "@/components/Badges";

function StatCard({ label, value, icon: Icon, suffix }) {
  return (
    <div className="border border-border p-6 bg-background transition-all duration-150 hover:-translate-y-[1px] hover:hard-shadow" data-testid={`stat-${label.toLowerCase().replace(/\s/g, "-")}`}>
      <div className="flex items-start justify-between">
        <div className="overline text-muted-foreground">{label}</div>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="font-display text-4xl font-black tracking-tighter mt-6 font-mono-data">
        {value}
        {suffix && <span className="text-lg text-muted-foreground ml-1">{suffix}</span>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ["stats"], queryFn: getStats });

  const activity = (data?.activity || []).map((a) => ({
    ...a,
    label: a.date.slice(5),
  }));
  const recent = data?.recent || [];

  return (
    <div>
      <header className="border-b border-border px-6 md:px-12 py-8">
        <div className="overline text-muted-foreground">Overview</div>
        <h1 className="font-display text-4xl sm:text-5xl font-black tracking-tighter mt-2">Dashboard</h1>
      </header>

      <div className="p-6 md:p-12 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Documents" value={isLoading ? "—" : fmtNumber(data.total_documents)} icon={FileText} />
          <StatCard label="Characters" value={isLoading ? "—" : fmtNumber(data.total_chars)} icon={Type} />
          <StatCard label="Words" value={isLoading ? "—" : fmtNumber(data.total_words)} icon={Hash} />
          <StatCard label="Avg Confidence" value={isLoading ? "—" : data.avg_confidence} suffix="%" icon={Gauge} />
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Activity chart */}
          <div className="lg:col-span-2 border border-border p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="overline text-muted-foreground">Activity — Documents / Day</div>
              <div className="font-mono-data text-xs text-muted-foreground">
                {fmtNumber(data?.success_rate || 0)}% success
              </div>
            </div>
            <div className="h-[280px]">
              {activity.length === 0 ? (
                <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                  No activity yet — scan a document to begin.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activity} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(223 100% 33%)" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="hsl(223 100% 33%)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" stroke="hsl(0 0% 90%)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fontFamily: "IBM Plex Mono" }} stroke="hsl(0 0% 70%)" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fontFamily: "IBM Plex Mono" }} stroke="hsl(0 0% 70%)" />
                    <Tooltip
                      contentStyle={{ border: "1px solid hsl(0 0% 88%)", borderRadius: 0, fontFamily: "IBM Plex Mono", fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="count" stroke="hsl(223 100% 33%)" strokeWidth={2} fill="url(#fill)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Breakdown */}
          <div className="border border-border p-6 flex flex-col">
            <div className="overline text-muted-foreground mb-6">Breakdown</div>
            <div className="space-y-4 font-mono-data text-sm flex-1">
              {[
                ["Completed", data?.completed ?? 0, "text-[hsl(var(--success))]"],
                ["Failed", data?.failed ?? 0, "text-destructive"],
                ["Total pages", data?.total_pages ?? 0, ""],
              ].map(([k, v, c]) => (
                <div key={k} className="flex items-center justify-between border-b border-border pb-3">
                  <span className="text-muted-foreground">{k}</span>
                  <span className={`font-semibold ${c}`}>{fmtNumber(v)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-border">
              <div className="overline text-muted-foreground mb-1">Success rate</div>
              <div className="font-display text-3xl font-black">{data?.success_rate ?? 0}%</div>
            </div>
          </div>
        </div>

        {/* Recent */}
        <div className="border border-border">
          <div className="flex items-center justify-between px-6 py-4 border-b border-border">
            <div className="overline text-muted-foreground">Recent Documents</div>
            <button
              onClick={() => navigate("/documents")}
              className="text-xs flex items-center gap-1 text-primary hover:underline font-medium"
              data-testid="view-all-btn"
            >
              View all <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          {recent.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground text-sm">No documents yet.</div>
          ) : (
            <div className="divide-y divide-border">
              {recent.map((d) => (
                <button
                  key={d.id}
                  onClick={() => navigate(`/documents/${d.id}`)}
                  className="w-full flex items-center gap-4 px-6 py-3 hover:bg-secondary/40 transition-colors text-left"
                  data-testid="recent-doc-row"
                >
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="font-mono-data text-sm truncate flex-1">{d.filename}</span>
                  <span className="hidden sm:block font-mono-data text-xs text-muted-foreground">
                    {fmtNumber(d.char_count)} chars
                  </span>
                  <StatusBadge status={d.status} />
                  <span className="hidden md:block font-mono-data text-xs text-muted-foreground w-28 text-right">
                    {fmtDate(d.created_at)} {fmtTime(d.created_at)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
