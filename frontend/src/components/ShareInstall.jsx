import { useEffect, useState } from "react";
import { Share2, Copy, Check, Download, Smartphone, QrCode, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function ShareInstall() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);

  const url = typeof window !== "undefined" ? window.location.origin : "";
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=8&color=06b6d4&bgcolor=0b1020&data=${encodeURIComponent(url)}`;
  const isIOS = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    toast.success("הקישור הועתק");
    setTimeout(() => setCopied(false), 1500);
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "የአይኔ ብርሃን · Ayine", text: "Ayine OCR", url });
      } catch (err) {
        // user-cancelled share throws AbortError — ignore that, log anything else
        if (err?.name !== "AbortError") console.error("share failed", err);
      }
    } else {
      copy();
    }
  };

  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    const res = await deferred.userChoice;
    if (res?.outcome === "accepted") toast.success("እየተጫነ ነው…");
    setDeferred(null);
  };

  return (
    <>
      <button onClick={() => setOpen(true)} data-testid="share-btn"
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-border hover:border-primary hover:text-primary transition-colors">
        <Share2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">አጋራ</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" data-testid="share-modal">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative w-full max-w-sm border border-border bg-card glass neon-border">
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <span className="overline flex items-center gap-2 text-primary"><QrCode className="h-4 w-4" /> אגף / አጋራ</span>
              <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>

            <div className="p-5 flex flex-col items-center">
              <div className="bg-[#0b1020] p-2 border border-primary/40 neon-glow">
                <img src={qr} alt="QR" width={220} height={220} data-testid="qr-image" />
              </div>
              <p className="text-xs text-muted-foreground mt-3 text-center">
                סרקו את הקוד בטלפון כדי לפתוח · ቅረጹ
              </p>

              <div className="w-full mt-4 flex items-center gap-2">
                <code className="flex-1 truncate text-xs font-mono-data bg-black/30 border border-border px-2 py-2" dir="ltr">{url}</code>
                <button onClick={copy} data-testid="copy-link-btn"
                  className="p-2 border border-border hover:border-primary hover:text-primary transition-colors">
                  {copied ? <Check className="h-4 w-4 text-[hsl(var(--success))]" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>

              <button onClick={share} data-testid="native-share-btn"
                className="w-full mt-3 flex items-center justify-center gap-2 py-2.5 border border-border hover:border-primary transition-colors text-sm">
                <Share2 className="h-4 w-4" /> שתף קישור / አጋራ
              </button>

              {/* Install */}
              <div className="w-full mt-4 pt-4 border-t border-border">
                <div className="overline text-muted-foreground mb-2 flex items-center gap-2"><Smartphone className="h-3.5 w-3.5" /> התקנה בטלפון</div>
                {installed ? (
                  <p className="text-xs text-[hsl(var(--success))]">✓ האפליקציה מותקנת</p>
                ) : deferred ? (
                  <button onClick={install} data-testid="install-btn"
                    className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground neon-glow text-sm">
                    <Download className="h-4 w-4" /> התקן אפליקציה
                  </button>
                ) : isIOS ? (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    באייפון: הקישו על <b>שיתוף</b> בספארי ואז <b>"הוסף למסך הבית"</b>.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    בכרום/אנדרואיד: תפריט ⋮ → <b>"התקן אפליקציה"</b> / "הוסף למסך הבית".
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
