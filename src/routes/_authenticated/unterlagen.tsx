import { createFileRoute } from "@tanstack/react-router";
import { FileText, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AppShell, EmptyState, GlassCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/unterlagen")({
  head: () => pageHead("Unterlagen", "Ablage für Pläne, Excel-Dateien und sonstige Unterlagen."),
  component: DocsPage,
});

interface FileEntry { name: string; size: number; created: string }

function DocsPage() {
  const [files, setFiles] = useState<FileEntry[] | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function load(userId: string) {
    const { data, error } = await supabase.storage.from("unterlagen").list(userId, { sortBy: { column: "created_at", order: "desc" } });
    if (error) toast.error("Unterlagen konnten nicht geladen werden.");
    setFiles((data ?? []).filter((f) => f.id).map((f) => ({ name: f.name, size: Number(f.metadata?.size ?? 0), created: f.created_at ?? "" })));
  }

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) { setUid(data.user.id); void load(data.user.id); }
    });
  }, []);

  async function upload(list: FileList | null) {
    if (!list || !uid) return;
    setBusy(true);
    for (const f of Array.from(list)) {
      const safe = f.name.replace(/[^\w.\-äöüÄÖÜß ]/g, "_");
      const { error } = await supabase.storage.from("unterlagen").upload(`${uid}/${Date.now()}_${safe}`, f);
      if (error) toast.error(`${f.name}: Hochladen fehlgeschlagen.`);
    }
    setBusy(false);
    toast.success("Hochgeladen.");
    void load(uid);
  }

  async function open(name: string) {
    const { data } = await supabase.storage.from("unterlagen").createSignedUrl(`${uid}/${name}`, 60);
    if (data) window.open(data.signedUrl, "_blank");
  }

  async function remove(name: string) {
    if (!uid || !confirm("Datei löschen?")) return;
    await supabase.storage.from("unterlagen").remove([`${uid}/${name}`]);
    void load(uid);
  }

  const display = (n: string) => n.replace(/^\d+_/, "");

  return (
    <AppShell
      title="Unterlagen"
      subtitle="Pläne, Excel-Dateien, Fotos und sonstige Dokumente"
      actions={
        <Button disabled={busy} onClick={() => input.current?.click()}>
          <Upload className="size-4" /> Hochladen
        </Button>
      }
    >
      <input ref={input} type="file" multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
      <div
        className="mb-6 rounded-2xl border-2 border-dashed border-border p-8 text-center text-sm text-muted-foreground"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); void upload(e.dataTransfer.files); }}
      >
        Dateien hierher ziehen (max. 50 MB pro Datei)
      </div>
      {files && files.length === 0 ? (
        <EmptyState title="Noch keine Unterlagen" description="Laden Sie Pläne, Excel-Dateien oder PDFs hoch." />
      ) : (
        <GlassCard className="divide-y divide-border p-0">
          {(files ?? []).map((f) => (
            <div key={f.name} className="flex items-center gap-3 px-4 py-3 text-sm">
              <FileText className="size-4 text-muted-foreground" />
              <button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:underline" onClick={() => void open(f.name)}>
                {display(f.name)}
              </button>
              <span className="num text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
              <span className="num w-24 text-right text-xs text-muted-foreground">{f.created ? new Date(f.created).toLocaleDateString("de-DE") : ""}</span>
              <Button size="icon" variant="ghost" className="text-destructive" onClick={() => void remove(f.name)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </GlassCard>
      )}
    </AppShell>
  );
}
