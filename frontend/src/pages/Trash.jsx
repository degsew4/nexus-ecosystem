import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, RotateCcw, FlameKindling, Phone } from "lucide-react";
import { toast } from "sonner";
import { getTrash, restoreRecord, purgeRecord, emptyTrash } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function Trash() {
  const qc = useQueryClient();
  const { data: items = [] } = useQuery({ queryKey: ["trash"], queryFn: getTrash });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["trash"] });
    qc.invalidateQueries({ queryKey: ["records"] });
    qc.invalidateQueries({ queryKey: ["stats"] });
  };

  const restoreMut = useMutation({ mutationFn: restoreRecord, onSuccess: () => { refresh(); toast.success("ተመልሷል"); } });
  const purgeMut = useMutation({ mutationFn: purgeRecord, onSuccess: () => { refresh(); toast.success("በቋሚነት ተሰርዟል"); } });
  const emptyMut = useMutation({ mutationFn: emptyTrash, onSuccess: (d) => { refresh(); toast.success(`${d.emptied} ተሰርዟል`); } });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display tracking-wide text-2xl neon-text flex items-center gap-2" style={{ fontWeight: 700 }}>
            <Trash2 className="h-6 w-6" /> መጣያ
          </h1>
          <p className="text-muted-foreground text-sm mt-1">የተሰረዙ ስሞች — መልሰው ይመልሱ ወይም በቋሚነት ያጥፉ</p>
        </div>
        {items.length > 0 && (
          <button onClick={() => { if (window.confirm("መጣያውን ሙሉ በሙሉ ላጥፋ?")) emptyMut.mutate(); }} data-testid="empty-trash-btn"
            className="flex items-center gap-2 px-3 py-2 text-sm border border-destructive text-destructive hover:bg-destructive hover:text-white transition-colors">
            <FlameKindling className="h-4 w-4" /> መጣያ አጽዳ
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="border border-dashed border-border p-16 text-center text-muted-foreground" data-testid="empty-trash">
          <Trash2 className="h-12 w-12 mx-auto mb-4" strokeWidth={1.2} />
          <p>መጣያው ባዶ ነው</p>
        </div>
      ) : (
        <div className="border border-border bg-card/50 divide-y divide-border" data-testid="trash-list">
          {items.map((rec) => (
            <div key={rec.id} className="flex items-center gap-4 px-4 py-3" data-testid="trash-row">
              <div className="h-10 w-10 border border-border bg-black/20 flex items-center justify-center overflow-hidden shrink-0">
                {rec.photo ? <img src={rec.photo} alt="" className="h-full w-full object-cover" /> : <span className="text-xs text-muted-foreground">—</span>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate">{rec.full_name || "(ስም የለም)"}</div>
                {rec.phone && <div className="flex items-center gap-1 text-xs text-muted-foreground font-mono-data"><Phone className="h-3 w-3" /> {rec.phone}</div>}
              </div>
              <span className={cn("text-xs font-mono-data px-2 py-0.5 border",
                rec.returned ? "text-[hsl(var(--success))] border-[hsl(var(--success))]/40" : "text-destructive border-destructive/40")}>
                {rec.returned ? "ተመልሷል" : "አልተመለሰም"}
              </span>
              <span className="text-xs font-mono-data text-muted-foreground">×{rec.quantity}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => restoreMut.mutate(rec.id)} data-testid="restore-btn"
                  className="p-2 text-muted-foreground hover:text-primary transition-colors" title="መልስ">
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button onClick={() => { if (window.confirm("በቋሚነት ላጥፋ?")) purgeMut.mutate(rec.id); }} data-testid="purge-btn"
                  className="p-2 text-muted-foreground hover:text-destructive transition-colors" title="በቋሚነት አጥፋ">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
