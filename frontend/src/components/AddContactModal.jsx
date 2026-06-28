import { useState, useRef, useEffect } from "react";
import { UserPlus, X, Check, Loader2, ImagePlus, Phone, Save } from "lucide-react";
import { toast } from "sonner";
import { createRecord, setRecordPhoto } from "@/lib/api";
import { cn } from "@/lib/utils";

const EMPTY = { full_name: "", phone: "", claim: "", quantity: 1, returned: false };

export default function AddContactModal({ open, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const reset = () => { setForm(EMPTY); setPhotoFile(null); setPhotoPreview(null); };

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const pickPhoto = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setPhotoFile(f);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(reader.result);
    reader.readAsDataURL(f);
  };

  const save = async () => {
    if (!form.full_name.trim()) { toast.error("ሙሉ ስም ያስፈልጋል"); return; }
    setBusy(true);
    let rec;
    try {
      rec = await createRecord({
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        claim: form.claim.trim(),
        quantity: parseInt(form.quantity, 10) || 1,
        returned: form.returned,
        source: "manual",
      });
    } catch {
      toast.error("ማስቀመጥ አልተሳካም");
      setBusy(false);
      return;
    }
    if (photoFile) {
      try {
        await setRecordPhoto(rec.id, photoFile);
      } catch {
        toast.error("ሰው ተቀምጧል — ግን ፎቶ አልተቀመጠም");
      }
    }
    toast.success("ተቀምጧል");
    reset();
    onSaved && onSaved();
    onClose();
    setBusy(false);
  };

  if (!open) return null;

  const field = "w-full px-3 py-2.5 bg-black/20 border border-border focus:border-primary focus:outline-none text-sm";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" data-testid="add-contact-modal">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md border border-border bg-card glass neon-border max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border sticky top-0 bg-card/95">
          <span className="overline flex items-center gap-2 text-primary"><UserPlus className="h-4 w-4" /> አዲስ ሰው / איש קשר חדש</span>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground" data-testid="close-add-contact"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-5 space-y-4">
          {/* photo */}
          <div className="flex items-center gap-3">
            <button onClick={() => fileRef.current?.click()} data-testid="contact-photo-btn"
              className="h-16 w-16 border border-border hover:border-primary flex items-center justify-center overflow-hidden bg-black/20 transition-colors shrink-0">
              {photoPreview ? <img src={photoPreview} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5 text-muted-foreground" />}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} data-testid="contact-photo-input" />
            <div className="text-xs text-muted-foreground">ፎቶ (ከተፈለገ)</div>
          </div>

          <div>
            <label className="overline text-muted-foreground">ሙሉ ስም *</label>
            <input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} dir="ltr"
              style={{ fontFamily: "'Noto Sans Ethiopic', var(--app-font), sans-serif" }}
              className={cn(field, "text-left")} data-testid="contact-name-input" placeholder="ሙሉ ስም" autoFocus />
          </div>

          <div>
            <label className="overline text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" /> ስልክ ቁጥር</label>
            <input value={form.phone} onChange={(e) => set("phone", e.target.value)} className={cn(field, "font-mono-data")} data-testid="contact-phone-input" placeholder="09........" dir="ltr" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="overline text-muted-foreground">ብዛት</label>
              <input type="number" min="0" value={form.quantity} onChange={(e) => set("quantity", e.target.value)} className={cn(field, "font-mono-data text-center")} data-testid="contact-quantity-input" />
            </div>
            <div>
              <label className="overline text-muted-foreground">ሁኔታ</label>
              <div className="flex gap-2">
                <button onClick={() => set("returned", true)} data-testid="contact-returned-yes"
                  className={cn("flex-1 py-2.5 text-xs border transition-colors", form.returned ? "bg-[hsl(var(--success))] border-[hsl(var(--success))] text-white" : "border-border text-muted-foreground hover:border-[hsl(var(--success))]")}>
                  ተመልሷል
                </button>
                <button onClick={() => set("returned", false)} data-testid="contact-returned-no"
                  className={cn("flex-1 py-2.5 text-xs border transition-colors", !form.returned ? "bg-destructive border-destructive text-white" : "border-border text-muted-foreground hover:border-destructive")}>
                  አልተመለሰም
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="overline text-muted-foreground">ይገባኛል</label>
            <input value={form.claim} onChange={(e) => set("claim", e.target.value)} dir="ltr"
              style={{ fontFamily: "'Noto Sans Ethiopic', var(--app-font), sans-serif" }}
              className={cn(field, "text-left")} data-testid="contact-claim-input" placeholder="ይገባኛል" />
          </div>

          <button onClick={save} disabled={busy} data-testid="save-contact-btn"
            className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground font-medium neon-glow hover:opacity-90 transition-opacity disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} አስቀምጥ / שמירה
          </button>
        </div>
      </div>
    </div>
  );
}
