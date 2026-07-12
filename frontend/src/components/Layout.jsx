import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Activity, History, SlidersHorizontal, Radio, FlaskConical, ScrollText } from "lucide-react";
import { api } from "@/lib/api";

const navItems = [
  { to: "/", label: "דשבורד", icon: Activity, testId: "nav-dashboard" },
  { to: "/report", label: "דוח סריקה", icon: ScrollText, testId: "nav-report" },
  { to: "/history", label: "היסטוריה", icon: History, testId: "nav-history" },
  { to: "/backtest", label: "Backtest", icon: FlaskConical, testId: "nav-backtest" },
  { to: "/settings", label: "הגדרות", icon: SlidersHorizontal, testId: "nav-settings" },
];

const fmtTime = (iso) =>
  iso ? new Date(iso).toLocaleString("he-IL", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export default function Layout() {
  const [sched, setSched] = useState(null);

  useEffect(() => {
    const load = () => api.schedulerStatus().then(setSched).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  const nextRun = sched?.jobs?.map((j) => j.next_run_il).filter(Boolean).sort()[0];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="md:w-56 shrink-0 border-b md:border-b-0 md:border-s-0 md:border-e border-[#272A30] bg-[#12161C] md:min-h-screen md:sticky md:top-0 md:h-screen flex md:flex-col">
        <div className="hidden md:block px-5 pt-6 pb-4 border-b border-[#272A30]">
          <div className="mono text-[10px] tracking-[0.2em] text-[#8A6410] uppercase">signal terminal</div>
          <h1 className="mono text-lg font-bold text-[#FFB000] mt-1">איתותי מסחר</h1>
        </div>
        <nav className="flex md:flex-col flex-1 md:py-3 w-full">
          {navItems.map(({ to, label, icon: Icon, testId }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              data-testid={testId}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 py-3 text-sm font-medium border-b-2 md:border-b-0 md:border-e-2 transition-colors flex-1 md:flex-none justify-center md:justify-start ${
                  isActive
                    ? "text-[#FFB000] border-[#FFB000] bg-[#1A1F26]"
                    : "text-[#9CA3AF] border-transparent hover:text-[#F3F4F6] hover:bg-[#1A1F26]"
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden md:block px-5 py-4 border-t border-[#272A30] text-xs space-y-2">
          <div className="flex items-center gap-2" data-testid="market-status">
            <span
              className={`w-2 h-2 rounded-full ${sched?.market_open ? "bg-[#00D9A3] pulse-dot" : "bg-[#5B6470]"}`}
            />
            <span className="text-[#9CA3AF]">{sched?.market_open ? "שוק פתוח" : "שוק סגור"}</span>
          </div>
          <div className="text-[#5B6470]">
            <div className="flex items-center gap-1.5">
              <Radio size={11} />
              <span>סריקה הבאה</span>
            </div>
            <div className="mono text-[#9CA3AF] mt-0.5" data-testid="next-scan-time">
              {fmtTime(nextRun)}
            </div>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0">
        <Outlet context={{ sched }} />
      </main>
    </div>
  );
}
