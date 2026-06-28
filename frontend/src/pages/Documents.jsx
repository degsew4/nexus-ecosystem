import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Search, FileText, Image as ImageIcon, Trash2, Eye } from "lucide-react";
import { toast } from "sonner";
import { getDocuments, deleteDocument } from "@/lib/api";
import { fmtNumber, fmtDate, fmtTime, fmtMs } from "@/lib/format";
import { ConfidenceBadge, StatusBadge } from "@/components/Badges";

export default function Documents() {
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["documents", search],
    queryFn: () => getDocuments(search),
  });

  const del = useMutation({
    mutationFn: deleteDocument,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      toast.success("Document deleted");
    },
    onError: () => toast.error("Failed to delete"),
  });

  return (
    <div>
      <header className="border-b border-border px-6 md:px-12 py-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="overline text-muted-foreground">Archive</div>
          <h1 className="font-display text-4xl sm:text-5xl font-black tracking-tighter mt-2">Documents</h1>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            data-testid="search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filename or text…"
            className="w-full pl-9 pr-3 py-2.5 border border-border bg-background font-mono-data text-sm focus:outline-none focus:ring-2 focus:ring-primary rounded-none"
          />
        </div>
      </header>

      <div className="p-6 md:p-12">
        {isLoading ? (
          <div className="text-muted-foreground text-sm py-12 text-center">Loading…</div>
        ) : docs.length === 0 ? (
          <div className="border border-dashed border-border p-16 text-center text-muted-foreground" data-testid="empty-documents">
            <FileText className="h-12 w-12 mx-auto mb-4" strokeWidth={1.2} />
            <p>{search ? "No documents match your search." : "No documents yet — run your first scan."}</p>
          </div>
        ) : (
          <div className="border border-border overflow-x-auto" data-testid="documents-table">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-secondary/50 border-b border-border">
                  {["File", "Type", "Status", "Conf.", "Chars", "Words", "Time", "Created", ""].map((h, i) => (
                    <th key={i} className="text-left overline text-muted-foreground px-4 py-3 font-bold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr
                    key={d.id}
                    className="border-b border-border hover:bg-secondary/30 transition-colors cursor-pointer"
                    onClick={() => navigate(`/documents/${d.id}`)}
                    data-testid="document-row"
                  >
                    <td className="px-4 py-3 max-w-[240px]">
                      <div className="flex items-center gap-2">
                        {d.file_type === "pdf" ? <FileText className="h-4 w-4 text-primary shrink-0" /> : <ImageIcon className="h-4 w-4 text-primary shrink-0" />}
                        <span className="font-mono-data truncate">{d.filename}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono-data text-xs uppercase text-muted-foreground">{d.file_type}</td>
                    <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                    <td className="px-4 py-3">{d.status === "completed" ? <ConfidenceBadge value={d.confidence} /> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-4 py-3 font-mono-data">{fmtNumber(d.char_count)}</td>
                    <td className="px-4 py-3 font-mono-data">{fmtNumber(d.word_count)}</td>
                    <td className="px-4 py-3 font-mono-data text-muted-foreground">{fmtMs(d.processing_ms)}</td>
                    <td className="px-4 py-3 font-mono-data text-xs text-muted-foreground whitespace-nowrap">
                      {fmtDate(d.created_at)} {fmtTime(d.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <button
                          onClick={(e) => { e.stopPropagation(); navigate(`/documents/${d.id}`); }}
                          className="p-1.5 text-muted-foreground hover:text-primary transition-colors"
                          data-testid="view-doc-btn"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); if (window.confirm(`Delete "${d.filename}"?`)) del.mutate(d.id); }}
                          className="p-1.5 text-muted-foreground hover:text-destructive transition-colors"
                          data-testid="delete-doc-btn"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
