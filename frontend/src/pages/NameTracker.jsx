import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Camera, CameraOff, Aperture, Send, Trash2, Plus, Check, X, Loader2, Search,
  ImagePlus, Phone,
} from "lucide-react";
import { toast } from "sonner";
import {
  getRecords, getRecord, getStats, createRecord, updateRecord, deleteRecord, uploadDocument, setRecordPhoto,
} from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

function StatCard({ label, value, accent }) {
  return (
    <div className="border border-border bg-card/60 p-4 sm:p-5 neon-border" data-testid={`stat-${label}`}>
      <div className="overline text-muted-foreground">{label}</div>
      <div className={cn("font-display text-3xl sm:text-4xl tracking-tight mt-2 font-mono-data", accent)} style={{ fontWeight: 700 }}>
        {value ?? 0}
      </div>
    </div>
  );
}

function PhotoThumb({ rec, onClick }) {
  const { data: photo } = useQuery({
    queryKey: ["photo", rec.id],
    queryFn: () => getRecord(rec.id).then((r) => r.photo || ""),
    enabled: !!rec.has_photo,
    staleTime: Infinity,
  });
  return (
    <button onClick={onClick} data-testid="photo-btn"
      className="h-12 w-12 border border-border hover:border-primary flex items-center justify-center overflow-hidden bg-black/20 transition-colors">
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4 text-muted-foreground" />}
    </button>
  );
}

export default function NameTracker() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileRef = useRef(null);
  const photoRef = useRef(null);
  const streamRef = useRef(null);
  const photoTargetRef = useRef(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [captured, setCaptured] = useState(null);
  const [preview, setPreview] = useState(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [rawText, setRawText] = useState("");
  const [status, setStatus] = useState("ካሜራ አብራ ወይም ምስል ስቀል");
  const [search, setSearch] = useState("");

  const { data: records = [] } = useQuery({
    queryKey: ["records", search],
    queryFn: () => getRecords(search),
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
  });
  const { data: stats } = useQuery({
    queryKey: ["stats"],
    queryFn: getStats,
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["records"] });
    qc.invalidateQueries({ queryKey: ["stats"] });
  };

  const patchMut = useMutation({ mutationFn: ({ id, patch }) => updateRecord(id, patch), onSuccess: refresh });
  const delMut = useMutation({ mutationFn: deleteRecord, onSuccess: () => { refresh(); toast.success("ወደ መጣያ ተወስዷል"); } });
  const addMut = useMutation({
    mutationFn: () => createRecord({ full_name: "", phone: "", returned: false, claim: "", quantity: 1, source: "manual" }),
    onSuccess: () => { refresh(); toast.success("አዲስ ረድፍ ተጨመረ"); },
  });
  const photoMut = useMutation({
    mutationFn: ({ id, file }) => setRecordPhoto(id, file),
    onSuccess: (_d, vars) => { qc.invalidateQueries({ queryKey: ["photo", vars.id] }); refresh(); toast.success("ፎቶ ተቀምጧል"); },
  });

  const stopCamera = useCallback(() => {
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);
  useEffect(() => () => stopCamera(), [stopCamera]);

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCameraOn(true);
      setStatus("ካሜራው በርቷል — ፎቶ ያንሱ");
    } catch (err) {
      setStatus("ካሜራ መክፈት አልተቻለም");
      toast.error("ካሜራ መክፈት አልተቻለም");
    }
  };

  const capture = () => {
    const video = videoRef.current, canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    canvas.width = video.videoWidth || 1280; canvas.height = video.videoHeight || 720;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.95);
    setCaptured(url); setPreview(url);
    setStatus("ፎቶ ተነስቷል — ወደ OCR ይላኩ");
  };

  const onPickFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { setCaptured(reader.result); setPreview(reader.result); setStatus("ምስል ተመርጧል — ወደ OCR ይላኩ"); };
    reader.readAsDataURL(f);
  };

  const upload = async () => {
    if (!captured) { toast.error("መጀመሪያ ፎቶ ያንሱ"); return; }
    setUploading(true); setProgress(15); setStatus("ወደ OCR በመላክ ላይ…");
    try {
      const blob = await (await fetch(captured)).blob();
      const res = await uploadDocument(blob, (p) => setProgress(Math.min(90, p)));
      setProgress(100);
      setRawText(res.raw_text || "");
      if (res.preview) setPreview(res.preview);
      refresh();
      setStatus(`${res.count} ስም ተገኝቷል`);
      toast.success(`${res.count} ስም ተጨምሯል`);
    } catch {
      setStatus("ስህተት ተፈጥሯል"); toast.error("OCR አልተሳካም");
    } finally {
      setUploading(false); setTimeout(() => setProgress(0), 1200);
    }
  };

  const triggerPhoto = (id) => { photoTargetRef.current = id; photoRef.current?.click(); };
  const onPhotoPicked = (e) => {
    const f = e.target.files?.[0];
    if (f && photoTargetRef.current) photoMut.mutate({ id: photoTargetRef.current, file: f });
    e.target.value = "";
  };

  const btn = "flex items-center gap-2 px-3 py-2 text-sm font-medium border transition-all duration-150";

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 py-6">
      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="ሙሉ ስም" value={stats?.total} accent="text-primary neon-text" />
        <StatCard label="ተመልሷል" value={stats?.returned} accent="text-[hsl(var(--success))]" />
        <StatCard label="አልተመለሰም" value={stats?.not_returned} accent="text-destructive" />
        <StatCard label="ብዛት" value={stats?.quantity} accent="text-accent" />
      </div>

      {/* Capture */}
      <section className="border border-border bg-card/50 mb-6">
        <div className="flex items-center justify-between flex-wrap gap-3 px-4 py-3 border-b border-border">
          <h2 className="font-display tracking-wide text-lg neon-text" style={{ fontWeight: 700 }}>ምስል ቅረጻ</h2>
          <div className="flex flex-wrap gap-2">
            <button data-testid="open-camera-btn" onClick={openCamera} disabled={cameraOn}
              className={cn(btn, cameraOn ? "border-border text-muted-foreground cursor-not-allowed" : "bg-primary text-primary-foreground border-primary neon-glow")}>
              <Camera className="h-4 w-4" /> ቅረጽ ካሜራ
            </button>
            <button data-testid="stop-camera-btn" onClick={() => { stopCamera(); setStatus("ካሜራው ቆሟል"); }} disabled={!cameraOn}
              className={cn(btn, "border-border hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed")}>
              <CameraOff className="h-4 w-4" /> አቁም
            </button>
            <button data-testid="capture-btn" onClick={capture} disabled={!cameraOn}
              className={cn(btn, "border-border hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed")}>
              <Aperture className="h-4 w-4" /> ፎቶ አንሳ
            </button>
            <button onClick={() => fileRef.current?.click()} className={cn(btn, "border-border hover:border-primary")}>
              <Plus className="h-4 w-4" /> ምስል ስቀል
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickFile} data-testid="file-input" />
            <button data-testid="upload-btn" onClick={upload} disabled={!captured || uploading}
              className={cn(btn, (!captured || uploading) ? "border-border text-muted-foreground cursor-not-allowed" : "bg-[hsl(var(--success))] text-white border-[hsl(var(--success))]")}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} ላክ ወደ OCR
            </button>
          </div>
        </div>

        <div className="h-1.5 bg-secondary">
          <div className="h-full bg-primary neon-glow transition-all duration-200" style={{ width: `${progress}%` }} data-testid="upload-progress" />
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="p-4 border-b lg:border-b-0 lg:border-r border-border">
            <div className="overline text-muted-foreground mb-2">ካሜራ</div>
            <div className="relative bg-black aspect-video flex items-center justify-center overflow-hidden border border-border">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
              {!cameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/40">
                  <Camera className="h-10 w-10 mb-2" strokeWidth={1.3} /><span className="text-sm">ካሜራ ጠፍቷል</span>
                </div>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <div className="p-4">
            <div className="overline text-muted-foreground mb-2">ቅድመ እይታ</div>
            <div className="border border-border bg-black/30 min-h-[150px] flex items-center justify-center p-2 mb-3">
              {preview ? <img src={preview} alt="preview" className="max-h-[220px] max-w-full object-contain" data-testid="preview-img" />
                : <span className="text-muted-foreground text-sm">እዚህ ፎቶ ይታያል</span>}
            </div>
            <div className="overline text-muted-foreground mb-1 flex justify-between">
              <span>OCR ውጤት</span>
              <span className="text-[0.6rem] normal-case tracking-normal text-primary font-mono-data" data-testid="ocr-status">{status}</span>
            </div>
            <pre data-testid="ocr-result" className="font-mono-data text-xs whitespace-pre-wrap border border-border p-2 min-h-[50px] max-h-[130px] overflow-auto bg-black/20">
{rawText || "ጥሬ ጽሑፍ እዚህ ይታያል"}
            </pre>
          </div>
        </div>
      </section>

      {/* Records */}
      <section className="border border-border bg-card/50">
        <div className="flex items-center justify-between flex-wrap gap-3 px-4 py-3 border-b border-border">
          <h2 className="font-display tracking-wide text-lg neon-text" style={{ fontWeight: 700 }}>
            የስም ዝርዝር {!user && <span className="text-[0.6rem] text-muted-foreground tracking-normal">(የጋራ)</span>}
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input data-testid="search-input" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="ፈልግ…"
                className="w-40 sm:w-56 pl-8 pr-3 py-2 bg-black/20 border border-border focus:border-primary focus:outline-none text-sm font-mono-data" />
            </div>
            <button data-testid="add-row-btn" onClick={() => addMut.mutate()} className={cn(btn, "border-border hover:border-primary")}>
              <Plus className="h-4 w-4" /> ረድፍ
            </button>
          </div>
        </div>

        <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={onPhotoPicked} data-testid="photo-input" />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm" data-testid="records-table">
            <thead>
              <tr className="bg-secondary/40 border-b border-border">
                <th className="overline text-muted-foreground px-3 py-3">ፎቶ</th>
                <th className="text-right overline text-muted-foreground px-3 py-3">ሙሉ ስም / ስልክ</th>
                <th className="overline text-[hsl(var(--success))] px-3 py-3">ተመልሷል</th>
                <th className="overline text-destructive px-3 py-3">አልተመለሰም</th>
                <th className="text-right overline text-muted-foreground px-3 py-3">ይገባኛል</th>
                <th className="overline text-muted-foreground px-3 py-3">ብዛት</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr><td colSpan={7} className="text-center text-muted-foreground py-12" data-testid="empty-records">
                  ምንም ስም የለም — ፎቶ በማንሳት ይጀምሩ
                </td></tr>
              ) : records.map((rec) => (
                <tr key={rec.id} className="border-b border-border hover:bg-primary/5 transition-colors" data-testid="record-row">
                  <td className="px-3 py-2">
                    <PhotoThumb rec={rec} onClick={() => triggerPhoto(rec.id)} />
                  </td>
                  <td className="px-3 py-2 min-w-[180px]">
                    <input defaultValue={rec.full_name}
                      onBlur={(e) => { if (e.target.value !== rec.full_name) patchMut.mutate({ id: rec.id, patch: { full_name: e.target.value } }); }}
                      placeholder="ሙሉ ስም"
                      className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-right" data-testid="name-input" />
                    <div className="flex items-center gap-1 mt-1">
                      <Phone className="h-3 w-3 text-muted-foreground shrink-0" />
                      <input defaultValue={rec.phone}
                        onBlur={(e) => { if (e.target.value !== rec.phone) patchMut.mutate({ id: rec.id, patch: { phone: e.target.value } }); }}
                        placeholder="ስልክ ቁጥር"
                        className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-1 py-0.5 text-right font-mono-data text-xs text-muted-foreground" data-testid="phone-input" dir="ltr" />
                    </div>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button onClick={() => patchMut.mutate({ id: rec.id, patch: { returned: true } })} data-testid="mark-returned-btn"
                      className={cn("h-7 w-7 inline-flex items-center justify-center border transition-colors",
                        rec.returned ? "bg-[hsl(var(--success))] border-[hsl(var(--success))] text-white" : "border-border text-transparent hover:border-[hsl(var(--success))]")}>
                      <Check className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button onClick={() => patchMut.mutate({ id: rec.id, patch: { returned: false } })} data-testid="mark-not-returned-btn"
                      className={cn("h-7 w-7 inline-flex items-center justify-center border transition-colors",
                        !rec.returned ? "bg-destructive border-destructive text-white" : "border-border text-transparent hover:border-destructive")}>
                      <X className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <input defaultValue={rec.claim}
                      onBlur={(e) => { if (e.target.value !== rec.claim) patchMut.mutate({ id: rec.id, patch: { claim: e.target.value } }); }}
                      className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-right font-mono-data" data-testid="claim-input" />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input type="number" min="0" defaultValue={rec.quantity}
                      onBlur={(e) => { const v = parseInt(e.target.value || "0", 10); if (v !== rec.quantity) patchMut.mutate({ id: rec.id, patch: { quantity: v } }); }}
                      className="w-16 bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-center font-mono-data" data-testid="quantity-input" />
                  </td>
                  <td className="px-3 py-2 text-center">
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
