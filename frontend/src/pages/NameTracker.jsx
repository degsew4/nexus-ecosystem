import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, Plus, Check, X, Search, ImagePlus, Phone, UserPlus, Download } from "lucide-react";
import { toast } from "sonner";
import {
  getRecords, getRecord, getStats, createRecord, updateRecord, deleteRecord, setRecordPhoto, exportRecords,
} from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import CameraScanner from "@/components/CameraScanner";
import AddContactModal from "@/components/AddContactModal";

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
  const photoRef = useRef(null);
  const photoTargetRef = useRef(null);
  const [search, setSearch] = useState("");
  const [showAddContact, setShowAddContact] = useState(false);
  const [exporting, setExporting] = useState(false);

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

  const triggerPhoto = (id) => { photoTargetRef.current = id; photoRef.current?.click(); };
  const onPhotoPicked = (e) => {
    const f = e.target.files?.[0];
    if (f && photoTargetRef.current) photoMut.mutate({ id: photoTargetRef.current, file: f });
    e.target.value = "";
  };

  const EXPORT_FORMATS = [
    { fmt: "xlsx", label: "Excel (.xlsx)" },
    { fmt: "pdf", label: "PDF" },
    { fmt: "csv", label: "CSV" },
    { fmt: "json", label: "JSON" },
    { fmt: "md", label: "Markdown" },
  ];
  const doExport = async (fmt) => {
    if (records.length === 0) { toast.error("ምንም ሰው የለም ለማውጣት"); return; }
    setExporting(true);
    try {
      await exportRecords(fmt);
      toast.success(`ወደ ${fmt.toUpperCase()} ተላከ`);
    } catch {
      toast.error("ማውጣት አልተሳካም");
    } finally {
      setExporting(false);
    }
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

      {/* Smart camera scanner */}
      <CameraScanner onComplete={refresh} />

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
                className="w-32 sm:w-52 pl-8 pr-3 py-2 bg-black/20 border border-border focus:border-primary focus:outline-none text-sm font-mono-data" />
            </div>
            <button data-testid="new-contact-btn" onClick={() => setShowAddContact(true)}
              className={cn(btn, "bg-primary text-primary-foreground border-primary neon-glow")}>
              <UserPlus className="h-4 w-4" /> አዲስ ሰው
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button data-testid="export-btn" disabled={exporting}
                  className={cn(btn, "border-border hover:border-primary disabled:opacity-50")} title="አውጣ">
                  <Download className="h-4 w-4" /> <span className="hidden sm:inline">አውጣ</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" data-testid="export-menu">
                {EXPORT_FORMATS.map(({ fmt, label }) => (
                  <DropdownMenuItem key={fmt} onClick={() => doExport(fmt)}
                    data-testid={`export-${fmt}`} className="cursor-pointer">
                    {label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <button data-testid="add-row-btn" onClick={() => addMut.mutate()} className={cn(btn, "border-border hover:border-primary")} title="ባዶ ረድፍ ጨምር">
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={onPhotoPicked} data-testid="photo-input" />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm" data-testid="records-table">
            <thead>
              <tr className="bg-secondary/40 border-b border-border">
                <th className="px-2 py-3"><span className="inline-block text-[0.6rem] font-bold tracking-wide whitespace-nowrap border-b-2 border-current pb-1 text-muted-foreground">ፎቶ</span></th>
                <th className="px-2 py-3 text-left"><span className="inline-block text-[0.6rem] font-bold tracking-wide whitespace-nowrap border-b-2 border-current pb-1 text-muted-foreground">ሙሉ ስም / ስልክ</span></th>
                <th className="px-2 py-3"><span className="inline-block text-[0.6rem] font-bold tracking-wide whitespace-nowrap border-b-2 border-current pb-1 text-[hsl(var(--success))]">ተመልሷል</span></th>
                <th className="px-2 py-3"><span className="inline-block text-[0.6rem] font-bold tracking-wide whitespace-nowrap border-b-2 border-current pb-1 text-destructive">አልተመለሰም</span></th>
                <th className="px-2 py-3 text-left"><span className="inline-block text-[0.6rem] font-bold tracking-wide whitespace-nowrap border-b-2 border-current pb-1 text-muted-foreground">ይገባኛል</span></th>
                <th className="px-2 py-3"><span className="inline-block text-[0.6rem] font-bold tracking-wide whitespace-nowrap border-b-2 border-current pb-1 text-muted-foreground">ብዛት</span></th>
                <th className="px-2 py-3"></th>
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
                    <input defaultValue={rec.full_name} dir="ltr"
                      onBlur={(e) => { if (e.target.value !== rec.full_name) patchMut.mutate({ id: rec.id, patch: { full_name: e.target.value } }); }}
                      placeholder="ሙሉ ስም"
                      style={{ fontFamily: "'Noto Sans Ethiopic', var(--app-font), sans-serif" }}
                      className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-left" data-testid="name-input" />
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
                    <input defaultValue={rec.claim} dir="ltr"
                      onBlur={(e) => { if (e.target.value !== rec.claim) patchMut.mutate({ id: rec.id, patch: { claim: e.target.value } }); }}
                      style={{ fontFamily: "'Noto Sans Ethiopic', var(--app-font), sans-serif" }}
                      className="w-full bg-transparent border border-transparent hover:border-border focus:border-primary focus:outline-none px-2 py-1 text-left" data-testid="claim-input" />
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

      <AddContactModal open={showAddContact} onClose={() => setShowAddContact(false)} onSaved={refresh} />
    </div>
  );
}
