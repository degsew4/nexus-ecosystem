import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogIn, UserPlus, Loader2, ShieldCheck, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

function formatErr(detail) {
  if (detail == null) return "ስህተት ተፈጥሯል";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e) => e?.msg || JSON.stringify(e)).join(" ");
  if (detail?.msg) return detail.msg;
  return String(detail);
}

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") await login(email, password);
      else await register(email, password, name);
      toast.success("እንኳን ደህና መጡ");
      navigate("/");
    } catch (err) {
      toast.error(formatErr(err?.response?.data?.detail) || "ስህተት");
    } finally {
      setBusy(false);
    }
  };

  const tab = "flex-1 py-2.5 text-sm font-medium transition-colors";
  const field = "w-full px-3 py-2.5 bg-black/20 border border-border focus:border-primary focus:outline-none text-sm";

  return (
    <div className="min-h-[calc(100vh-7rem)] flex items-center justify-center px-4 py-10 grid-hud">
      <div className="w-full max-w-md">
        <button onClick={() => navigate("/")} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
          <ArrowLeft className="h-4 w-4" /> ወደ ዝርዝር ተመለስ
        </button>

        <div className="border border-border bg-card/70 glass neon-border">
          <div className="p-6 text-center border-b border-border">
            <div className="inline-flex h-12 w-12 items-center justify-center bg-primary text-primary-foreground neon-glow mb-3">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="font-display tracking-wide text-xl neon-text" style={{ fontWeight: 700 }}> የግል መግቢያ</h1>
            <p className="text-muted-foreground text-sm mt-1">ለግላዊነት — የእርስዎ ዝርዝር ለእርስዎ ብቻ</p>
          </div>

          <div className="flex border-b border-border">
            <button onClick={() => setMode("login")} data-testid="tab-login"
              className={cn(tab, mode === "login" ? "text-primary border-b-2 border-primary bg-primary/5" : "text-muted-foreground")}>ግባ</button>
            <button onClick={() => setMode("register")} data-testid="tab-register"
              className={cn(tab, mode === "register" ? "text-primary border-b-2 border-primary bg-primary/5" : "text-muted-foreground")}>ተመዝገብ</button>
          </div>

          <form onSubmit={submit} className="p-6 space-y-4">
            {mode === "register" && (
              <div>
                <label className="overline text-muted-foreground">ስም</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className={field} data-testid="name-field" placeholder="ስም" />
              </div>
            )}
            <div>
              <label className="overline text-muted-foreground">ኢሜይል</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} data-testid="email-field" placeholder="you@email.com" dir="ltr" />
            </div>
            <div>
              <label className="overline text-muted-foreground">የይለፍ ቃል</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className={field} data-testid="password-field" placeholder="••••••" dir="ltr" />
            </div>
            <button type="submit" disabled={busy} data-testid="submit-auth-btn"
              className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground font-medium neon-glow hover:opacity-90 transition-opacity disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "login" ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              {mode === "login" ? "ግባ" : "ተመዝገብ"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
