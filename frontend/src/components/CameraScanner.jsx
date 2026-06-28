import { useRef, useState, useEffect } from "react";
import {
  Camera, Aperture, SwitchCamera, Zap, ZapOff, Plus, Send, X, Loader2, ScanLine, CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { useCamera } from "@/hooks/useCamera";
import { scanDocuments } from "@/lib/api";
import { cn } from "@/lib/utils";

async function dataUrlToBlob(url) {
  return (await fetch(url)).blob();
}

export default function CameraScanner({ onComplete }) {
  const cam = useCamera();
  const fileRef = useRef(null);
  const [shots, setShots] = useState([]); // array of dataURLs
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null); // {raw_text, count, pages}
  const [status, setStatus] = useState("ካሜራ አብራ ወይም ምስሎች ጨምር");

  const addShot = (url) => setShots((s) => [...s, { id: crypto.randomUUID(), url }]);
  const removeShot = (id) => setShots((s) => s.filter((x) => x.id !== id));

  useEffect(() => {
    if (cam.error) {
      toast.error("המצלמה לא נפתחה — אשרו הרשאת מצלמה ב­דפדפן, ודאו חיבור מאובטח (HTTPS), או השתמשו ב‑\u00ABምስሎች ጨምር\u00BB", { duration: 6000 });
    }
  }, [cam.error]);

  const onCapture = () => {
    const url = cam.capture();
    if (!url) { toast.error("ካሜራ አልተዘጋጀም"); return; }
    addShot(url);
    setStatus(`${shots.length + 1} ምስል ተነስቷል`);
  };

  const onPickFiles = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((f) => {
      const reader = new FileReader();
      reader.onload = () => addShot(reader.result);
      reader.readAsDataURL(f);
    });
    e.target.value = "";
  };

  const runScan = async () => {
    if (shots.length === 0) { toast.error("መጀመሪያ ምስል ያንሱ"); return; }
    setBusy(true); setProgress(10); setStatus("ሰነዱ በ AI እየተነበበ ነው…");
    try {
      const blobs = await Promise.all(shots.map((x) => dataUrlToBlob(x.url)));
      const res = await scanDocuments(blobs, (p) => setProgress(Math.min(90, p)));
      setProgress(100);
      setResult(res);
      setStatus(`✓ ${res.count} ስም ከ${res.pages?.length || shots.length} ገጽ ተገኝቷል`);
      toast.success(`${res.count} ስም ተጨምሯል`);
      setShots([]);
      onComplete && onComplete(res);
    } catch (err) {
      setStatus("ስህተት ተፈጥሯል");
      toast.error("ስካን አልተሳካም");
    } finally {
      setBusy(false);
      setTimeout(() => setProgress(0), 1200);
    }
  };

  const ctrlBtn = "flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium border transition-all duration-150";
  const lastPreview = result?.pages?.filter((p) => p.preview).slice(-1)[0]?.preview;
  const anyDetected = result?.pages?.some((p) => p.detected);

  return (
    <section className="border border-border bg-card/50 mb-6" data-testid="camera-scanner">
      <div className="flex items-center justify-between flex-wrap gap-3 px-4 py-3 border-b border-border">
        <h2 className="font-display tracking-wide text-lg neon-text flex items-center gap-2" style={{ fontWeight: 700 }}>
          <ScanLine className="h-5 w-5" /> ካሜራ &amp; ስማርት ስካነር
        </h2>
        <div className="flex flex-wrap gap-2">
          {!cam.active ? (
            <button data-testid="open-camera-btn" onClick={() => cam.start()}
              className={cn(ctrlBtn, "bg-primary text-primary-foreground border-primary neon-glow")}>
              <Camera className="h-4 w-4" /> ቅረጽ ካሜራ
            </button>
          ) : (
            <>
              <button data-testid="capture-btn" onClick={onCapture}
                className={cn(ctrlBtn, "bg-primary text-primary-foreground border-primary neon-glow")}>
                <Aperture className="h-4 w-4" /> ፎቶ አንሳ
              </button>
              <button data-testid="switch-camera-btn" onClick={cam.switchCamera}
                className={cn(ctrlBtn, "border-border hover:border-primary")} title="החלף מצלמה">
                <SwitchCamera className="h-4 w-4" />
              </button>
              {cam.caps.torch && (
                <button data-testid="torch-btn" onClick={cam.toggleTorch}
                  className={cn(ctrlBtn, cam.torchOn ? "border-primary text-primary neon-border" : "border-border hover:border-primary")} title="פלאש">
                  {cam.torchOn ? <Zap className="h-4 w-4" /> : <ZapOff className="h-4 w-4" />}
                </button>
              )}
            </>
          )}
          <button onClick={() => fileRef.current?.click()} className={cn(ctrlBtn, "border-border hover:border-primary")}>
            <Plus className="h-4 w-4" /> ምስሎች ጨምር
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={onPickFiles} data-testid="file-input" />
        </div>
      </div>

      {/* progress */}
      <div className="h-1.5 bg-secondary">
        <div className="h-full bg-primary neon-glow transition-all duration-200" style={{ width: `${progress}%` }} data-testid="scan-progress" />
      </div>

      <div className="grid lg:grid-cols-2">
        {/* camera / framing */}
        <div className="p-4 border-b lg:border-b-0 lg:border-r border-border">
          <div className="flex items-center justify-between mb-2">
            <span className="overline text-muted-foreground">ካሜራ</span>
            {cam.caps.zoom && cam.active && (
              <div className="flex items-center gap-2">
                <span className="text-[0.6rem] text-muted-foreground font-mono-data">ZOOM</span>
                <input type="range" min={cam.caps.zoom.min} max={cam.caps.zoom.max} step={cam.caps.zoom.step}
                  value={cam.zoom} onChange={(e) => cam.setZoom(parseFloat(e.target.value))}
                  className="w-24 accent-[hsl(var(--primary))]" data-testid="zoom-slider" />
              </div>
            )}
          </div>
          <div onClick={() => cam.active && onCapture()}
            className={cn("relative bg-black aspect-video flex items-center justify-center overflow-hidden border border-border",
              cam.active && "cursor-pointer")}>
            <video ref={cam.videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
            {/* framing guides */}
            {cam.active && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-6 border border-primary/30" />
                <span className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-primary" />
                <span className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-primary" />
                <span className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-primary" />
                <span className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-primary" />
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[0.65rem] font-mono-data text-primary/90 bg-black/40 px-2 py-0.5 rounded-sm">
                  ፎቶ ለማንሳት ይንኩ · הקש לצילום
                </span>
              </div>
            )}
            {!cam.active && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/50 px-4 text-center">
                <Camera className="h-10 w-10 mb-2" strokeWidth={1.3} />
                <span className="text-sm">{cam.error ? "המצלמה לא נפתחה" : "ካሜራ ጠፍቷል · המצלמה כבויה"}</span>
                {cam.error && (
                  <span className="text-[0.7rem] text-white/40 mt-1 max-w-[260px]">
                    אשרו הרשאת מצלמה / נדרש HTTPS · או «ምስሎች ጨምር» להעלאה
                  </span>
                )}
              </div>
            )}
            {busy && <div className="scanline" style={{ top: 0 }} />}
          </div>

          {/* captured shots strip */}
          {shots.length > 0 && (
            <div className="mt-3">
              <div className="overline text-muted-foreground mb-1">ገጾች ({shots.length})</div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {shots.map((s, i) => (
                  <div key={s.id} className="relative shrink-0" data-testid="shot-thumb">
                    <img src={s.url} alt={`shot ${i + 1}`} className="h-16 w-16 object-cover border border-border" />
                    <button onClick={() => removeShot(s.id)} data-testid="remove-shot-btn"
                      className="absolute -top-1.5 -right-1.5 h-5 w-5 bg-destructive text-white flex items-center justify-center">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <button onClick={runScan} disabled={busy} data-testid="scan-btn"
                className={cn("mt-3 w-full flex items-center justify-center gap-2 py-3 font-medium border transition-all duration-150",
                  busy ? "border-border text-muted-foreground cursor-not-allowed" : "bg-[hsl(var(--success))] text-white border-[hsl(var(--success))]")}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                ስካን አድርግ ({shots.length})
              </button>
            </div>
          )}
        </div>

        {/* result */}
        <div className="p-4">
          <div className="overline text-muted-foreground mb-2 flex items-center justify-between">
            <span>የተስተካከለ ስካን</span>
            {result && (
              <span data-testid="detected-badge" className={cn("text-[0.6rem] normal-case tracking-normal font-mono-data flex items-center gap-1",
                anyDetected ? "text-[hsl(var(--success))]" : "text-muted-foreground")}>
                {anyDetected && <CheckCircle2 className="h-3 w-3" />}
                {anyDetected ? "ሰነድ ተስተካክሏል" : "ሙሉ ምስል"}
              </span>
            )}
          </div>
          <div className="border border-border bg-black/30 min-h-[220px] flex items-center justify-center p-2 mb-3">
            {lastPreview ? <img src={lastPreview} alt="scan" className="max-h-[360px] max-w-full object-contain" data-testid="scan-preview" />
              : <span className="text-muted-foreground text-sm">የተስተካከለው ስካን እዚህ ይታያል</span>}
          </div>
          <div className="overline text-muted-foreground mb-1 flex justify-between">
            <span>OCR ውጤት · דיגיטלי</span>
            <span className="text-[0.6rem] normal-case tracking-normal text-primary font-mono-data" data-testid="scan-status">{status}</span>
          </div>
          <pre dir="ltr" data-testid="ocr-result"
            style={{ fontFamily: "'Noto Sans Ethiopic', 'IBM Plex Mono', monospace" }}
            className="text-sm leading-relaxed text-left whitespace-pre-wrap border border-border p-3 min-h-[120px] max-h-[320px] overflow-auto bg-black/20">
{result?.raw_text || "ጥሬ ጽሑፍ እዚህ ይታያል"}
          </pre>
        </div>
      </div>
    </section>
  );
}
