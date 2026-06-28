import { NavLink, useLocation } from "react-router-dom";
import { ScanText, LayoutGrid, Files, Github } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Scan", icon: ScanText, end: true, testid: "nav-scan" },
  { to: "/dashboard", label: "Dashboard", icon: LayoutGrid, testid: "nav-dashboard" },
  { to: "/documents", label: "Documents", icon: Files, testid: "nav-documents" },
];

export default function Layout({ children }) {
  const location = useLocation();
  return (
    <div className="min-h-screen flex flex-col md:flex-row" data-testid="app-shell">
      {/* Sidebar */}
      <aside className="md:w-64 md:min-h-screen border-b md:border-b-0 md:border-r border-border flex md:flex-col bg-background sticky top-0 z-30">
        <div className="p-5 md:p-8 border-r md:border-r-0 md:border-b border-border flex items-center gap-3">
          <div className="h-9 w-9 bg-primary text-primary-foreground flex items-center justify-center hard-shadow">
            <ScanText className="h-5 w-5" strokeWidth={2.4} />
          </div>
          <div className="leading-none">
            <div className="font-display font-black text-xl tracking-tighter">LUMEN</div>
            <div className="overline text-muted-foreground mt-1">OCR Engine</div>
          </div>
        </div>

        <nav className="flex md:flex-col md:p-4 flex-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = item.end
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                data-testid={item.testid}
                className={cn(
                  "flex items-center gap-3 px-5 md:px-4 py-4 md:py-3 text-sm font-medium transition-all duration-150 border-l-2 md:border-l-2",
                  active
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary"
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={active ? 2.6 : 2} />
                <span className="hidden sm:inline">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="hidden md:block p-4 border-t border-border">
          <a
            href="https://emergent.sh"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors font-mono-data"
          >
            <Github className="h-3.5 w-3.5" /> built on emergent
          </a>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
