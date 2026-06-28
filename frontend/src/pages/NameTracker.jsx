import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Camera, CameraOff, Aperture, Send, Trash2, Plus, Check, X, Loader2, ScanText,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

async function fetchRecords() {
  const r = await fetch(`${API}/v1/records`);
  return r.json();
}
async function fetchStats() {
  const r = await fetch(`${API}/v1/stats`);
  return r.json();
}

function StatCard({ label, value, accent }) {
  return (
    <div className="border border-border bg-background p-5" data-testid={`stat-${label}`}>
      <div className="overline text-muted-foreground">{label}</div>
      <div className={cn("font-display text-4xl font-black tracking-tighter mt-3 font-mono-data", accent)}>
        {value}
      </div>
    </div>
  );
}

export default function NameTracker() {
  const qc = useQueryClient();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [captured, setCaptured] = useState(null); // dataURL
  const [preview, setPreview] = useState(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [rawText, setRawText] = useState("");
  const [status, setStatus] = useState("ካሜራውን አብራ ወይም ምስል ስቀል።");

  const { data: records = [] } = useQuery({ queryKey: ["records"], queryFn: fetchRecords });
  const { data: stats = { total: 0, returned: 0, not_returned: 0, quantity: 0 } } =
    useQuery({ queryKey: ["stats"], queryFn: fetchStats });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["records"] });
    qc.invalidateQueries({ queryKey: ["stats"] });
  };

  const patchMut = useMutation({
    mutationFn: async ({ id, patch }) => {
      const r = await fetch(`${API}/v1/records/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      return r.json();
    },
    onSuccess: refresh,
  });

  const delMut = useMutation({
    mutationFn: async (id) => {
      await fetch(`${API}/v1/records/${id}`, { method: "DELETE" });
    },
    onSuccess: () => { refresh(); toast.success("ተሰርዟል"); },
  });

  const addMut = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${API}/v1/records`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: "", returned: false, claim: "", quantity: 1, source: "manual" }),
      });
      return r.json();
    },
    onSuccess: () => { refresh(); toast.success("አዲስ ረድፍ ተጨመረ"); },
  });

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      setStatus("ካሜራው በርቷል። ፎቶ ለማንሳት ይጫኑ።");
    } catch (err) {
      setStatus("ካሜራ መክፈት አልተቻለም፦ " + err.message);
      toast.error("ካሜራ መክፈት አልተቻለም");
    }
  };

  const capture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.95);
    setCaptured(url);
    setPreview(url);
    setStatus("ፎቶ ተነስቷል። ወደ OCR ይላኩ።");
  };

  const onPickFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCaptured(reader.result);
      setPreview(reader.result);
      setStatus("ምስል ተመርጧል። ወደ OCR ይላኩ።");
    };
    reader.readAsDataURL(f);
  };

  const upload = async () => {
    if (!captured) { toast.error("መጀመሪያ ፎቶ ያንሱ"); return; }
    setUploading(true);
    setProgress(20);
    setStatus("ወደ OCR በመላክ ላይ...");
    try {
      const blob = await (await fetch(captured)).blob();
      const form = new FormData();
      form.append("file", blob, "capture.jpg");
      form.append("source_type", "camera");

      const res = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${API}/v1/documents/upload`, true);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) setProgress(Math.round((evt.loaded / evt.total) * 80) + 10);
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300
          ? resolve(JSON.parse(xhr.responseText))
          : reject(new Error(xhr.responseText)));
        xhr.onerror = () => reject(new Error("network"));
        xhr.send(form);
      });

      setProgress(100);
      setRawText(res.raw_text || "");
      if (res.preview) setPreview(res.preview);
      refresh();
      setStatus(`${res.count} ስም(ዎች) ተገኝተዋል።`);
      toast.success(`${res.count} ስም ተጨምሯል`);
    } catch (err) {
      setStatus("ስህተት በመላክ ላይ ተፈጥሯል።");
      toast.error("OCR አልተሳካም");
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 1200);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-8">
      {/* Header */}
      <header className="text-center mb-8">
        <div className="inline-flex items-center gap-3">
          <div className="h-11 w-11 bg-primary text-primary-foreground flex items-center justify-center hard-shadow">
            <ScanText className="h-6 w-6" strokeWidth={2.4} />
          </div>
          <div className="text-left leading-none">
            <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight">የአይኔ ብርሃን</h1>
            <p className="overline text-muted-foreground mt-1">የስም ዝርዝር</p>
          </div>
        </div>
      </header>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="ሙሉ ስም" value={stats.total} />
        <StatCard label="ተመልሷል" value={stats.returned} accent="text-[hsl(var(--success))]" />
        <StatCard label="አልተመለሰም" value={stats.not_returned} accent="text-destructive" />
        <StatCard label="ብዛት" value={stats.quantity} />
      </div>

      {/* Capture card */}
      <section className="border border-border bg-background mb-6">
        <div className="flex items-center justify-between flex-wrap gap-3 px-5 py-4 border-b border-border">
          <h2 className="font-display text-xl font-bold tracking-tight">ምስል ቅረጻ</h2>
          <div className="flex flex-wrap gap-2">
            <button data-testid="open-camera-btn" onClick={openCamera} disabled={cameraOn}
              className={cn("flex items-center gap-2 px-3 py-2 text-sm font-medium border transition-all duration-150",
                cameraOn ? "border-border text-muted-foreground cursor-not-allowed"
                  : "bg-primary text-primary-foreground border-primary hover:-translate-y-[1px] hard-shadow")}>
              <Camera className="h-4 w-4" /> ቅረጽ ካሜራ
            </button>
            <button data-testid="stop-camera-btn" onClick={() => { stopCamera(); setStatus("ካሜራው ቆሟል።"); }} disabled={!cameraOn}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium border border-border hover:bg-secondary transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <CameraOff className="h-4 w-4" /> ካሜራ አቁም
            </button>
            <button data-testid="capture-btn" onClick={capture} disabled={!cameraOn}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium border border-border hover:bg-secondary transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <Aperture className="h-4 w-4" /> ፎቶ አንሳ
            </button>
            <button onClick={() => fileRef.current?.click()}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium border border-border hover:bg-secondary transition-colors">
              <Plus className="h-4 w-4" /> ምስል ስቀል
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickFile} data-testid="file-input" />
            <button data-testid="upload-btn" onClick={upload} disabled={!captured || uploading}
              className={cn("flex items-center gap-2 px-3 py-2 text-sm font-medium border transition-all duration-150",
                !captured || uploading ? "border-border text-muted-foreground cursor-not-allowed"
                  : "bg-[hsl(var(--success))] text-white border-[hsl(var(--success))] hover:-translate-y-[1px]")}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} ላክ ወደ OCR
            </button>
          </div>
        </div>

        {/* progress */}
        <div className="h-2 bg-secondary">
          <div className="h-full bg-primary transition-all duration-200" style={{ width: `${progress}%` }} data-testid="upload-progress" />
        </div>

        <div className="grid lg:grid-cols-2 gap-0">
          {/* camera */}
          <div className="p-5 border-b lg:border-b-0 lg:border-r border-border">
            <div className="overline text-muted-foreground mb-3">ካሜራ</div>
            <div className="relative bg-black aspect-video flex items-center justify-center overflow-hidden border border-border">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
              {!cameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/50">
                  <Camera className="h-10 w-10 mb-2" strokeWidth={1.4} />
                  <span className="text-sm">ካሜራው ጠፍቷል</span>
                </div>
              )}
              {uploading && <div className="scanline" style={{ top: 0 }} />}
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* preview + raw */}
          <div className="p-5">
            <div className="overline text-muted-foreground mb-3">ቅድመ እይታ</div>
            <div className="border border-border bg-secondary min-h-[180px] flex items-center justify-center p-3 mb-3">
              {preview ? (
                <img src={preview} alt="preview" className="max-h-[260px] max-w-full object-contain" data-testid="preview-img" />
              ) : (
                <span className="text-muted-foreground text-sm">እዚህ የተነሳው ፎቶ ይታያል።</span>
              )}
            </div>
            <div className="overline text-muted-foreground mb-2 flex items-center justify-between">
              <span>OCR ውጤት</span>
              <span className="text-[0.65rem] normal-case tracking-normal text-primary font-mono-data" data-testid="ocr-status">{status}</span>
            </div>
            <pre data-testid="ocr-result"
              className="font-mono-data text-sm whitespace-pre-wrap border border-border p-3 min-h-[60px] max-h-[160px] overflow-auto bg-background">
{rawText || "ጥሬ ጽሑፍ እዚህ ይታያል።"}
            </pre>
          </div>
        </div>
      </section>

      {/* Records table */}
      <section className="border border-border bg-background">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-display text-xl font-bold tracking-tight">የስም ዝርዝር</h2>
          <button data-testid="add-row-btn" onClick={() => addMut.mutate()}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium border border-border hover:bg-secondary transition-colors">
            <Plus className="h-4 w-4" /> ረድፍ ጨምር
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm" data-testid="records-table">
            <thead>
              <tr className="bg-secondary/50 border-b border-border">
                <th className="text-right overline text-muted-foreground px-4 py-3">ሙሉ ስም</th>
                <th className="overline text-[hsl(var(--success))] px-4 py-3">ተመልሷል</th>
                <th className="overline text-destructive px-4 py-3">አልተመለሰም</th>
                <th className="text-right overline text-muted-foreground px-4 py-3">ይገባኛል</th>
                <th className="overline text-muted-foreground px-4 py-3">ብዛት</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-muted-foreground py-12" data-testid="empty-records">
                  ምንም ስም የለም — ፎቶ በማንሳት ይጀምሩ።
                </td></tr>
              ) : records.map((rec) => (
                <tr key={rec.id} className="border-b border-border hover:bg-secondary/30 transition-colors" data-testid="record-row">
                  <td className="px-4 py-2">
                    <input
                      defaultValue={rec.full_name}
                      onBlur={(e) => { if (e.target.value !== rec.full_name) patchMut.mutate({ id: rec.id, patch: { full_name: e.target.value } }); }}
                      className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-right"
                      data-testid="name-input"
                    />
                  </td>
                  <td className="px-4 py-2 text-center">
                    <button
                      onClick={() => patchMut.mutate({ id: rec.id, patch: { returned: true } })}
                      data-testid="mark-returned-btn"
                      className={cn("h-7 w-7 inline-flex items-center justify-center border transition-colors",
                        rec.returned ? "bg-[hsl(var(--success))] border-[hsl(var(--success))] text-white"
                          : "border-border text-transparent hover:border-[hsl(var(--success))]")}>
                      <Check className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-4 py-2 text-center">
                    <button
                      onClick={() => patchMut.mutate({ id: rec.id, patch: { returned: false } })}
                      data-testid="mark-not-returned-btn"
                      className={cn("h-7 w-7 inline-flex items-center justify-center border transition-colors",
                        !rec.returned ? "bg-destructive border-destructive text-white"
                          : "border-border text-transparent hover:border-destructive")}>
                      <X className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-4 py-2">
                    <input
                      defaultValue={rec.claim}
                      onBlur={(e) => { if (e.target.value !== rec.claim) patchMut.mutate({ id: rec.id, patch: { claim: e.target.value } }); }}
                      className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-right font-mono-data"
                      data-testid="claim-input"
                    />
                  </td>
                  <td className="px-4 py-2 text-center">
                    <input
                      type="number" min="0"
                      defaultValue={rec.quantity}
                      onBlur={(e) => { const v = parseInt(e.target.value || "0", 10); if (v !== rec.quantity) patchMut.mutate({ id: rec.id, patch: { quantity: v } }); }}
                      className="w-16 bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-center font-mono-data"
                      data-testid="quantity-input"
                    />
                  </td>
                  <td className="px-4 py-2 text-center">
                    <button onClick={() => delMut.mutate(rec.id)} data-testid="delete-record-btn"
                      className="p-1.5 text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
