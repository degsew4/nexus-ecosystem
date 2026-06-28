import { Palette, Type, ALargeSmall, Check } from "lucide-react";
import { useSettings, THEMES, FONTS, SIZES } from "@/contexts/SettingsContext";
import { cn } from "@/lib/utils";

export default function Settings() {
  const { theme, font, size, setTheme, setFont, setSize } = useSettings();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-display tracking-wide text-2xl neon-text mb-1" style={{ fontWeight: 700 }}>ቅንብሮች</h1>
      <p className="text-muted-foreground text-sm mb-8">ገጽታ፣ ጽሕፈት እና መጠን ያስተካክሉ</p>

      {/* Theme */}
      <section className="border border-border bg-card/50 mb-5">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <Palette className="h-4 w-4 text-primary" /><span className="overline">ገጽታ (Theme)</span>
        </div>
        <div className="p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          {THEMES.map((t) => (
            <button key={t.id} onClick={() => setTheme(t.id)} data-testid={`theme-${t.id}`}
              className={cn("relative border p-3 flex flex-col items-center gap-2 transition-all duration-150",
                theme === t.id ? "border-primary neon-border" : "border-border hover:border-primary/60")}>
              <span className="h-8 w-8 rounded-full border border-white/20" style={{ background: t.swatch, boxShadow: `0 0 12px ${t.swatch}` }} />
              <span className="text-xs font-mono-data">{t.label}</span>
              {theme === t.id && <Check className="absolute top-1 right-1 h-3.5 w-3.5 text-primary" />}
            </button>
          ))}
        </div>
      </section>

      {/* Font */}
      <section className="border border-border bg-card/50 mb-5">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <Type className="h-4 w-4 text-primary" /><span className="overline">ጽሕፈት (Font)</span>
        </div>
        <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {FONTS.map((f) => (
            <button key={f.id} onClick={() => setFont(f.id)} data-testid={`font-${f.label.replace(/\s/g, '-')}`}
              className={cn("border p-3 text-center transition-all duration-150",
                font === f.id ? "border-primary neon-border text-primary" : "border-border hover:border-primary/60")}
              style={{ fontFamily: `${f.id}, 'Noto Sans Ethiopic', sans-serif` }}>
              <div className="text-base">{f.label}</div>
              <div className="text-xs text-muted-foreground mt-1">አበገ Aa 123</div>
            </button>
          ))}
        </div>
      </section>

      {/* Size */}
      <section className="border border-border bg-card/50">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <ALargeSmall className="h-4 w-4 text-primary" /><span className="overline">የፊደል መጠን (Size)</span>
        </div>
        <div className="p-4 grid grid-cols-3 gap-3">
          {SIZES.map((s) => (
            <button key={s.id} onClick={() => setSize(s.id)} data-testid={`size-${s.id}`}
              className={cn("border p-3 transition-all duration-150",
                size === s.id ? "border-primary neon-border text-primary" : "border-border hover:border-primary/60")}>
              <span className={cn(s.id === "small" && "text-sm", s.id === "normal" && "text-base", s.id === "large" && "text-lg")}>{s.label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="mt-6 border border-border bg-card/30 p-4">
        <div className="overline text-muted-foreground mb-2">ቅድመ እይታ</div>
        <h3 className="font-display text-xl neon-text" style={{ fontWeight: 700 }}>የአይኔ ብርሃን</h3>
        <p className="mt-1">ይህ የጽሕፈት ናሙና ነው። This is a sample text. 1234567890</p>
      </div>
    </div>
  );
}
