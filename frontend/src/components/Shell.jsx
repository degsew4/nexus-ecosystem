import { NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ScanLine, Trash2, Settings, LogIn, LogOut, User, ListChecks } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getStats } from "@/lib/api";
import { cn } from "@/lib/utils";
import RadioBar from "@/components/RadioBar";
import ShareInstall from "@/components/ShareInstall";

function NavItem({ to, icon: Icon, label, badge, testid }) {
  return (
    <NavLink to={to} end data-testid={testid}
      className={({ isActive }) => cn(
        "relative flex items-center gap-2 px-3 py-2 text-sm font-medium transition-all duration-150 border-b-2",
        isActive ? "border-primary text-primary neon-text" : "border-transparent text-muted-foreground hover:text-foreground"
      )}>
      <Icon className="h-4 w-4" />
      <span className="hidden sm:inline">{label}</span>
      {badge > 0 && (
        <span className="ml-1 px-1.5 text-[0.6rem] font-mono-data bg-destructive text-destructive-foreground rounded-sm">{badge}</span>
      )}
    </NavLink>
  );
}

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { data: stats } = useQuery({ queryKey: ["stats"], queryFn: getStats });

  return (
    <div className="min-h-screen grid-hud">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-border glass">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button onClick={() => navigate("/")} className="flex items-center gap-2.5 shrink-0">
            <div className="h-9 w-9 bg-primary text-primary-foreground flex items-center justify-center neon-glow">
              <ScanLine className="h-5 w-5" strokeWidth={2.4} />
            </div>
            <div className="text-left leading-none">
              <div className="font-display font-700 text-base tracking-wider neon-text" style={{ fontWeight: 700 }}>የአይኔ ብርሃን</div>
              <div className="overline text-muted-foreground text-[0.55rem] mt-0.5">AYINE · OCR</div>
            </div>
          </button>

          <nav className="flex items-center">
            <NavItem to="/" icon={ListChecks} label="ዝርዝር" testid="nav-list" />
            <NavItem to="/trash" icon={Trash2} label="መጣያ" badge={stats?.trash || 0} testid="nav-trash" />
            <NavItem to="/settings" icon={Settings} label="ቅንብር" testid="nav-settings" />
          </nav>

          <div className="shrink-0 flex items-center gap-2">
            <ShareInstall />
            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:flex items-center gap-1.5 text-xs font-mono-data text-muted-foreground">
                  <User className="h-3.5 w-3.5 text-primary" /> {user.name}
                </span>
                <button onClick={logout} data-testid="logout-btn"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border hover:border-destructive hover:text-destructive transition-colors">
                  <LogOut className="h-3.5 w-3.5" /> ውጣ
                </button>
              </div>
            ) : (
              <button onClick={() => navigate("/login")} data-testid="login-nav-btn"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary text-primary-foreground hover:opacity-90 transition-opacity neon-glow">
                <LogIn className="h-3.5 w-3.5" /> ግባ
              </button>
            )}
          </div>
        </div>
        <RadioBar />
      </header>

      <main>{children}</main>
    </div>
  );
}
