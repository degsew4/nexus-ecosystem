import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save, RotateCcw } from "lucide-react";
import { api } from "@/lib/api";

const WEIGHT_LABELS = {
  gap: "גאפ ממחיר סגירה",
  vol: "יחס נפח (יומי/ממוצע)",
  float: "פלואט נמוך",
  rsi: "מומנטום RSI",
  catalyst: "קטליזטור חדשותי",
  si: "Short Interest",
  atr: "ATR (תנודתיות)",
  vwap: "מעל VWAP",
};

const SSL_LABELS = {
  baseline: "Baseline - HMA Length",
  channel_mult: "Channel Multiplier",
  ssl1: "SSL1 - SMA Period",
  ssl2: "SSL2 Length (JMA)",
  cont_atr: "Continuation ATR",
  exit_len: "Exit - HMA Length",
  atr_period: "ATR Period",
  atr_mult: "ATR Multiplier",
  jma_phase: "Jurik Phase",
  cooldown_bars: "Cooldown (נרות)",
};

const DEFAULT_WEIGHTS = { gap: 8, vol: 7, float: 5, rsi: 5, catalyst: 6, si: 5, atr: 4, vwap: 3 };

export default function Settings() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.settings().then(setSettings).catch(() => toast.error("טעינת ההגדרות נכשלה"));
  }, []);

  if (!settings) return <div className="p-6 text-[#5B6470] text-sm">טוען הגדרות...</div>;

  const setWeight = (k, v) => setSettings((p) => ({ ...p, weights: { ...p.weights, [k]: Number(v) } }));
  const setParam = (k, v) => setSettings((p) => ({ ...p, ssl_params: { ...p.ssl_params, [k]: Number(v) } }));

  const save = async () => {
    setSaving(true);
    try {
      await api.saveSettings({
        weights: settings.weights,
        ssl_params: settings.ssl_params,
        min_score_alert: settings.min_score_alert,
        signal_lookback_bars: settings.signal_lookback_bars,
        min_tier: settings.min_tier,
      });
      toast.success("ההגדרות נשמרו - ייכנסו לתוקף בסריקה הבאה");
    } catch {
      toast.error("השמירה נכשלה");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl" data-testid="settings-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">הגדרות האלגוריתם</h1>
          <p className="text-xs text-[#5B6470] mt-0.5">משקלי מודל הניקוד + פרמטרים של SSL Hybrid - זהים ללוגיקה מהקוד המקורי</p>
        </div>
        <button
          data-testid="save-settings-btn"
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 bg-[#FFB000] text-[#0A0C0F] font-bold text-sm px-4 py-2 rounded-sm hover:bg-[#FFC233] disabled:opacity-60 transition-colors"
        >
          <Save size={15} />
          {saving ? "שומר..." : "שמור הגדרות"}
        </button>
      </div>

      <section className="panel p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF]">משקלי מודל הניקוד (0-10)</h2>
          <button
            data-testid="reset-weights-btn"
            onClick={() => setSettings((p) => ({ ...p, weights: { ...DEFAULT_WEIGHTS } }))}
            className="flex items-center gap-1 text-[11px] text-[#5B6470] hover:text-[#FFB000] transition-colors"
          >
            <RotateCcw size={11} /> אפס לברירת מחדל
          </button>
        </div>
        <div className="space-y-4">
          {Object.keys(WEIGHT_LABELS).map((k) => (
            <div key={k} className="grid grid-cols-[140px_1fr_36px] items-center gap-4">
              <label className="text-xs text-[#9CA3AF]">{WEIGHT_LABELS[k]}</label>
              <input
                data-testid={`weight-slider-${k}`}
                type="range"
                min="0"
                max="10"
                step="1"
                value={settings.weights[k] ?? 0}
                onChange={(e) => setWeight(k, e.target.value)}
                className="w-full accent-[#FFB000]"
                dir="ltr"
              />
              <span className="mono text-sm text-[#FFB000] text-center">{settings.weights[k] ?? 0}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF] mb-4">פרמטרים SSL Hybrid</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Object.keys(SSL_LABELS).map((k) => (
            <div key={k} className="flex flex-col gap-1">
              <label className="text-[10px] mono text-[#5B6470]" dir="ltr">{SSL_LABELS[k]}</label>
              <input
                data-testid={`ssl-param-${k}`}
                type="number"
                step="0.1"
                value={settings.ssl_params[k] ?? 0}
                onChange={(e) => setParam(k, e.target.value)}
                className="bg-[#0A0C0F] border border-[#272A30] rounded-sm px-2 py-1.5 mono text-sm focus:outline-none focus:border-[#FFB000]"
                dir="ltr"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="mono text-xs uppercase tracking-[0.15em] text-[#9CA3AF] mb-4">הגדרות סריקה</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[#9CA3AF]">עוצמת איתות מינימלית</label>
            <select
              data-testid="min-tier-select"
              value={settings.min_tier || "weak"}
              onChange={(e) => setSettings((p) => ({ ...p, min_tier: e.target.value }))}
              className="bg-[#0A0C0F] border border-[#272A30] rounded-sm px-2 py-1.5 text-sm focus:outline-none focus:border-[#FFB000]"
            >
              <option value="weak">חלש ומעלה (הכל)</option>
              <option value="med">בינוני ומעלה</option>
              <option value="strong">חזק בלבד</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[#9CA3AF]">ציון מינימלי להתראה</label>
            <input
              data-testid="min-score-input"
              type="number"
              min="0"
              max="100"
              value={settings.min_score_alert ?? 0}
              onChange={(e) => setSettings((p) => ({ ...p, min_score_alert: Number(e.target.value) }))}
              className="bg-[#0A0C0F] border border-[#272A30] rounded-sm px-2 py-1.5 mono text-sm focus:outline-none focus:border-[#FFB000]"
              dir="ltr"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[#9CA3AF]">חלון איתות (נרות 5 דק׳ אחורה)</label>
            <input
              data-testid="lookback-input"
              type="number"
              min="1"
              max="30"
              value={settings.signal_lookback_bars ?? 6}
              onChange={(e) => setSettings((p) => ({ ...p, signal_lookback_bars: Number(e.target.value) }))}
              className="bg-[#0A0C0F] border border-[#272A30] rounded-sm px-2 py-1.5 mono text-sm focus:outline-none focus:border-[#FFB000]"
              dir="ltr"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
