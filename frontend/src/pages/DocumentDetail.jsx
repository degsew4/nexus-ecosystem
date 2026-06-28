import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import {
  ResizablePanelGroup, ResizablePanel, ResizableHandle,
} from "@/components/ui/resizable";
import { ArrowLeft, Copy, Download, Check, ZoomIn, ZoomOut, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getDocument } from "@/lib/api";
import { fmtNumber, fmtDate, fmtTime, fmtMs } from "@/lib/format";
import { ConfidenceBadge, StatusBadge } from "@/components/Badges";

export default function DocumentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);

  const { data: doc, isLoading, isError } = useQuery({
    queryKey: ["document", id],
    queryFn: () => getDocument(id),
  });

  const copyText = async () => {
    if (!doc?.full_text) return;
    await navigator.clipboard.writeText(doc.full_text);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 1500);
  };

  const downloadText = () => {
    if (!doc?.full_text) return;
    const blob = new Blob([doc.full_text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(doc.filename || "extracted").replace(/\.[^.]+$/, "")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading document…
      </div>
    );
  }

  if (isError || !doc) {
    return (
      <div className="p-12">
        <button onClick={() => navigate("/documents")} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="border border-dashed border-border p-16 text-center text-muted-foreground">Document not found.</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen" data-testid="document-detail">
      <header className="border-b border-border px-6 md:px-8 py-4 flex items-center gap-4 shrink-0">
        <button
          onClick={() => navigate(-1)}
          data-testid="back-btn"
          className="p-2 border border-border hover:bg-secondary transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="font-mono-data text-sm truncate font-semibold">{doc.filename}</div>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground font-mono-data">
            <span>{fmtDate(doc.created_at)} {fmtTime(doc.created_at)}</span>
            <span>·</span>
            <span>{doc.page_count} page{doc.page_count !== 1 ? "s" : ""}</span>
            <span>·</span>
            <span>{fmtMs(doc.processing_ms)}</span>
          </div>
        </div>
        <StatusBadge status={doc.status} />
        {doc.status === "completed" && <ConfidenceBadge value={doc.confidence} />}
      </header>

      {/* stat strip */}
      <div className="grid grid-cols-4 border-b border-border shrink-0">
        {[
          ["Chars", fmtNumber(doc.char_count)],
          ["Words", fmtNumber(doc.word_count)],
          ["Lines", fmtNumber(doc.line_count)],
          ["Language", doc.language],
        ].map(([l, v], i) => (
          <div key={l} className={`px-6 py-3 ${i < 3 ? "border-r border-border" : ""}`}>
            <div className="overline text-muted-foreground text-[0.6rem]">{l}</div>
            <div className="font-mono-data text-sm font-semibold mt-1 truncate">{v}</div>
          </div>
        ))}
      </div>

      <ResizablePanelGroup direction="horizontal" className="flex-1 min-h-0">
        {/* Original */}
        <ResizablePanel defaultSize={48} minSize={25}>
          <div className="h-full flex flex-col bg-secondary">
            <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-background shrink-0">
              <span className="overline text-muted-foreground">Original</span>
              <div className="flex items-center gap-1">
                <button onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))} className="p-1.5 hover:bg-secondary transition-colors" data-testid="zoom-out-btn">
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="font-mono-data text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
                <button onClick={() => setZoom((z) => Math.min(3, z + 0.2))} className="p-1.5 hover:bg-secondary transition-colors" data-testid="zoom-in-btn">
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6 flex items-start justify-center">
              {doc.preview ? (
                <img
                  src={doc.preview}
                  alt={doc.filename}
                  className="border border-border shadow-sm transition-transform duration-150 origin-top"
                  style={{ transform: `scale(${zoom})` }}
                  data-testid="original-preview"
                />
              ) : (
                <div className="flex flex-col items-center text-muted-foreground mt-16">
                  <FileText className="h-16 w-16 mb-3" strokeWidth={1.2} />
                  <span className="font-mono-data text-sm">No preview available</span>
                </div>
              )}
            </div>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Text */}
        <ResizablePanel defaultSize={52} minSize={25}>
          <div className="h-full flex flex-col bg-background">
            <div className="flex items-center justify-between px-4 py-2 border-b border-border shrink-0">
              <span className="overline text-muted-foreground">Extracted Text</span>
              <div className="flex items-center gap-1">
                <button onClick={copyText} className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-border hover:bg-secondary transition-colors" data-testid="detail-copy-btn">
                  {copied ? <Check className="h-3.5 w-3.5 text-[hsl(var(--success))]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button onClick={downloadText} className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-border hover:bg-secondary transition-colors" data-testid="detail-download-btn">
                  <Download className="h-3.5 w-3.5" /> .txt
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6">
              {doc.status === "failed" ? (
                <div className="text-destructive font-mono-data text-sm">
                  Processing failed: {doc.error || "unknown error"}
                </div>
              ) : doc.page_count > 1 ? (
                <div className="space-y-8" data-testid="detail-text">
                  {doc.pages.map((p) => (
                    <div key={p.page}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="overline text-muted-foreground">Page {p.page}</span>
                        <ConfidenceBadge value={p.confidence} />
                      </div>
                      <pre className="font-mono-data text-sm leading-relaxed whitespace-pre-wrap">{p.text || "(no text)"}</pre>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="font-mono-data text-sm leading-relaxed whitespace-pre-wrap" data-testid="detail-text">
                  {doc.full_text || "(no text detected)"}
                </pre>
              )}
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
