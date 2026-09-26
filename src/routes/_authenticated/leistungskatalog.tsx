import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AppShell, EmptyState, GlassCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { eur } from "@/lib/invoice/invoice";

export const Route = createFileRoute("/_authenticated/leistungskatalog")({
  head: () => pageHead("Leistungskatalog", "Wiederkehrende Leistungen mit Menge, Einheit und Preis anlegen."),
  component: CatalogPage,
});

interface Service { id: string; title: string; unit: string; quantity: number; unit_price: number; kind: string }

const emptyDraft = { title: "", unit: "St.", quantity: 1, unit_price: 0, kind: "position" };

function CatalogPage() {
  const [items, setItems] = useState<Service[] | null>(null);
  const [draft, setDraft] = useState(emptyDraft);

  async function load() {
    const { data } = await supabase.from("leistungen").select("*").order("title");
    setItems((data ?? []) as Service[]);
  }
  useEffect(() => { void load(); }, []);

  async function add() {
    if (!draft.title.trim()) { toast.error("Bitte eine Bezeichnung eingeben."); return; }
    const { error } = await supabase.from("leistungen").insert(draft);
    if (error) { toast.error("Konnte nicht gespeichert werden."); return; }
    setDraft(emptyDraft);
    toast.success("Leistung angelegt.");
    void load();
  }

  async function update(id: string, p: Partial<Service>) {
    setItems((s) => s?.map((x) => (x.id === id ? { ...x, ...p } : x)) ?? null);
    const { error } = await supabase.from("leistungen").update(p).eq("id", id);
    if (error) toast.error("Änderung konnte nicht gespeichert werden.");
  }

  async function remove(id: string) {
    if (!confirm("Leistung löschen?")) return;
    await supabase.from("leistungen").delete().eq("id", id);
    void load();
  }

  return (
    <AppShell title="Leistungskatalog" subtitle="Einmal anlegen – in jeder Rechnung per Klick auswählen">
      <GlassCard className="mb-6">
        <p className="label-caps mb-3">Neue Leistung</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-20"><p className="mb-1 text-xs text-muted-foreground">Menge</p>
            <Input type="number" value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) || 0 })} /></div>
          <div className="w-24"><p className="mb-1 text-xs text-muted-foreground">Einheit</p>
            <Input value={draft.unit} list="cat-units" onChange={(e) => setDraft({ ...draft, unit: e.target.value })} /></div>
          <div className="min-w-64 flex-1"><p className="mb-1 text-xs text-muted-foreground">Bezeichnung</p>
            <Input value={draft.title} placeholder="z. B. Paket – Wohnflächenberechnung – Express"
              onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && void add()} /></div>
          <div className="w-32"><p className="mb-1 text-xs text-muted-foreground">Einzelpreis € (netto)</p>
            <Input type="number" step="0.01" value={draft.unit_price} onChange={(e) => setDraft({ ...draft, unit_price: Number(e.target.value) || 0 })} /></div>
          <label className="flex items-center gap-2 pb-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={draft.kind === "text"} onChange={(e) => setDraft({ ...draft, kind: e.target.checked ? "text" : "position" })} />
            nur Textzeile
          </label>
          <Button onClick={() => void add()}><Plus className="size-4" /> Anlegen</Button>
        </div>
        <datalist id="cat-units"><option value="St." /><option value="h" /><option value="m²" /><option value="pauschal" /></datalist>
      </GlassCard>

      {items && items.length === 0 ? (
        <EmptyState title="Noch keine Leistungen" description="Legen Sie oben Ihre erste Leistung an." />
      ) : (
        <GlassCard className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left">
              <tr className="border-b border-border">
                <th className="label-caps w-24 px-4 py-3">Menge</th>
                <th className="label-caps w-28 px-4 py-3">Einheit</th>
                <th className="label-caps px-4 py-3">Bezeichnung</th>
                <th className="label-caps w-36 px-4 py-3">Einzelpreis €</th>
                <th className="label-caps w-32 px-4 py-3 text-right">Gesamt</th>
                <th className="w-12" />
              </tr>
            </thead>
            <tbody>
              {(items ?? []).map((s) => (
                <tr key={s.id} className="border-b border-border/60 last:border-0">
                  {s.kind === "text" ? (
                    <td colSpan={2} className="px-4 py-2 text-xs text-muted-foreground">Textzeile</td>
                  ) : (
                    <>
                      <td className="px-4 py-2"><Input type="number" value={s.quantity} onChange={(e) => void update(s.id, { quantity: Number(e.target.value) || 0 })} /></td>
                      <td className="px-4 py-2"><Input value={s.unit} list="cat-units" onChange={(e) => void update(s.id, { unit: e.target.value })} /></td>
                    </>
                  )}
                  <td className="px-4 py-2"><Input value={s.title} onChange={(e) => void update(s.id, { title: e.target.value })} /></td>
                  <td className="px-4 py-2">{s.kind === "text" ? null : (
                    <Input type="number" step="0.01" value={s.unit_price} onChange={(e) => void update(s.id, { unit_price: Number(e.target.value) || 0 })} />)}</td>
                  <td className="num px-4 py-2 text-right">{s.kind === "text" ? "" : eur(Number(s.quantity) * Number(s.unit_price))}</td>
                  <td className="px-2 py-2">
                    <Button size="icon" variant="ghost" className="text-destructive" onClick={() => void remove(s.id)}><Trash2 className="size-4" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}
    </AppShell>
  );
}
