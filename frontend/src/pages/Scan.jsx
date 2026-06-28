import { useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { UploadCloud, FileText, Image as ImageIcon, Copy, Download, X, Loader2, Check, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { runOCR } from "@/lib/api";
import { fmtNumber, fmtMs } from "@/lib/format";
import { ConfidenceBadge } from "@/components/Badges";
import { cn } from "@/lib/utils";

const ACCEPT = ".png,.jpg,.jpeg,.webp,.pdf";

export default function Scan() {
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [progress, setProgress] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  const selectFile = useCallback((f) => {
    if (!f) return;
    const ok = /\.(png|jpe?g|webp|pdf)$/i.test(f.name);
    if (!ok) {
      toast.error("Unsupported file. Use PNG, JPG, WEBP or PDF.");
      return;
    }
    setResult(null);
    setFile(f);
    if (f.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(f));
    } else {
      setPreviewUrl(null);
    }
  }, []);

  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files?.[0]) selectFile(e.dataTransfer.files[0]);
  };

  const extract = async () => {
    if (!file) return;
    setProcessing(true);
    setProgress(0);
    try {
      const doc = await runOCR(file, setProgress);
      setResult(doc);
      toast.success(`Extracted ${fmtNumber(doc.char_count)} characters`);
    } catch (err) {
      const msg = err?.response?.data?.detail || "OCR failed. Please try again.";
      toast.error(typeof msg === "string" ? msg : "OCR failed");
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPreviewUrl(null);
    setResult(null);
    setProgress(0);
    if (inputRef.current) inputRef.current.value = "";
  };

  const copyText = async () => {
    if (!result?.full_text) return;
    await navigator.clipboard.writeText(result.full_text);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 1500);
  };

  const downloadText = () => {
    if (!result?.full_text) return;
    const blob = new Blob([result.full_text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(result.filename || "extracted").replace(/\.[^.]+$/, "")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <header className="border-b border-border px-6 md:px-12 py-8">
        <div className="overline text-muted-foreground">Optical Character Recognition</div>
        <h1 className="font-display text-4xl sm:text-5xl font-black tracking-tighter mt-2">
          Scan &amp; Extract Text
        </h1>
        <p className="text-muted-foreground mt-3 max-w-xl leading-relaxed">
          Drop an image or PDF. The vision engine reads it and returns clean, copyable text
          with a legibility score.
        </p>
      </header>

      <div className="grid lg:grid-cols-2">
        {/* LEFT: upload / preview */}
        <section className="border-b lg:border-b-0 lg:border-r border-border p-6 md:p-12">
          <div className="overline text-muted-foreground mb-4">Source</div>

          {!file ? (
            <div
              data-testid="upload-dropzone"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
              className={cn(
                "border-2 border-dashed p-12 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-150 grid-bg min-h-[360px]",
                drag ? "border-primary bg-primary/5" : "border-border hover:border-foreground"
              )}
            >
              <div className="h-16 w-16 bg-background border border-border flex items-center justify-center mb-5 hard-shadow">
                <UploadCloud className="h-7 w-7 text-primary" strokeWidth={2} />
              </div>
              <div className="font-display text-2xl font-bold tracking-tight">Drag &amp; Drop</div>
              <p className="text-muted-foreground mt-2 text-sm">
                or click to browse — PNG, JPG, WEBP, PDF
              </p>
              <input
                ref={inputRef}
                data-testid="file-input"
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => selectFile(e.target.files?.[0])}
              />
            </div>
          ) : (
            <div className="border border-border bg-secondary relative min-h-[360px] flex flex-col">
              <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-background">
                <div className="flex items-center gap-2 min-w-0">
                  {file.type === "application/pdf" ? (
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-primary shrink-0" />
                  )}
                  <span className="font-mono-data text-sm truncate" data-testid="selected-filename">{file.name}</span>
                </div>
                <button
                  data-testid="remove-file-btn"
                  onClick={reset}
                  className="text-muted-foreground hover:text-destructive transition-colors p-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 relative flex items-center justify-center p-4 overflow-hidden">
                {previewUrl ? (
                  <img src={previewUrl} alt="preview" className="max-h-[420px] max-w-full object-contain border border-border" />
                ) : (
                  <div className="flex flex-col items-center text-muted-foreground">
                    <FileText className="h-16 w-16 mb-3" strokeWidth={1.2} />
                    <span className="font-mono-data text-sm">PDF document ready</span>
                  </div>
                )}
                {processing && <div className="scanline" style={{ top: 0 }} />}
              </div>
            </div>
          )}

          <button
            data-testid="extract-btn"
            disabled={!file || processing}
            onClick={extract}
            className={cn(
              "mt-6 w-full flex items-center justify-center gap-2 py-4 font-medium transition-all duration-150 rounded-none",
              !file || processing
                ? "bg-secondary text-muted-foreground cursor-not-allowed"
                : "bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-[1px] hard-shadow"
            )}
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {progress < 100 ? `Uploading ${progress}%` : "Reading text…"}
              </>
            ) : (
              <>
                Extract Text <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </section>

        {/* RIGHT: result */}
        <section className="p-6 md:p-12">
          <div className="flex items-center justify-between mb-4">
            <div className="overline text-muted-foreground">Extracted Text</div>
            {result && (
              <div className="flex items-center gap-2">
                <ConfidenceBadge value={result.confidence} />
              </div>
            )}
          </div>

          {!result && !processing && (
            <div className="border border-border min-h-[360px] flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
              <FileText className="h-12 w-12 mb-4" strokeWidth={1.2} />
              <p className="max-w-xs text-sm leading-relaxed">
                Extracted text will appear here once you run the scan.
              </p>
            </div>
          )}

          {processing && (
            <div className="border border-border min-h-[360px] flex flex-col items-center justify-center text-center p-8">
              <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
              <div className="font-display text-lg font-bold">Analyzing document</div>
              <p className="text-muted-foreground text-sm mt-1 font-mono-data">vision engine · gpt-4o</p>
            </div>
          )}

          {result && (
            <div className="fade-up" data-testid="ocr-result">
              <div className="grid grid-cols-4 border border-border mb-4">
                {[
                  ["Chars", fmtNumber(result.char_count)],
                  ["Words", fmtNumber(result.word_count)],
                  ["Pages", result.page_count],
                  ["Time", fmtMs(result.processing_ms)],
                ].map(([label, val], i) => (
                  <div key={label} className={cn("p-3", i < 3 && "border-r border-border")}>
                    <div className="overline text-muted-foreground text-[0.6rem]">{label}</div>
                    <div className="font-mono-data text-lg font-semibold mt-1">{val}</div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 mb-3">
                <button
                  data-testid="copy-text-btn"
                  onClick={copyText}
                  className="flex items-center gap-2 px-3 py-2 text-sm border border-border hover:bg-secondary transition-colors rounded-none"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[hsl(var(--success))]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  data-testid="download-text-btn"
                  onClick={downloadText}
                  className="flex items-center gap-2 px-3 py-2 text-sm border border-border hover:bg-secondary transition-colors rounded-none"
                >
                  <Download className="h-3.5 w-3.5" /> .txt
                </button>
                <button
                  onClick={() => navigate(`/documents/${result.id}`)}
                  className="flex items-center gap-2 px-3 py-2 text-sm border border-border hover:bg-secondary transition-colors rounded-none ml-auto"
                >
                  Detail <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <textarea
                data-testid="extracted-text"
                readOnly
                value={result.full_text || "(no text detected)"}
                className="w-full h-[320px] border border-border p-4 font-mono-data text-sm leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-primary bg-background whitespace-pre-wrap"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
