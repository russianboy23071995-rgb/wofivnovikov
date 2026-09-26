import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { eur, newItemId, type InvoiceItem } from "@/lib/invoice/invoice";

interface Service {
  id: string;
  title: string;
  unit: string;
  quantity: number;
  unit_price: number;
  kind: string;
}

export function ServiceCatalog({ onPick }: { onPick: (item: InvoiceItem) => void }) {
  const [services, setServices] = useState<Service[]>([]);
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState(false);

  async function load() {
    const { data } = await supabase.from("leistungen").select("*").order("title");
    setServices((data ?? []) as Service[]);
  }
  useEffect(() => { void load(); }, []);

  async function remove(id: string) {
    if (!confirm("Leistung aus dem Katalog löschen?")) return;
    await supabase.from("leistungen").delete().eq("id", id);
    void load();
  }

  async function update(id: string, p: Partial<Service>) {
    setServices((s) => s.map((x) => (x.id === id ? { ...x, ...p } : x)));
    const { error } = await supabase.from("leistungen").update(p).eq("id", id);
    if (error) toast.error("Änderung konnte nicht gespeichert werden.");
  }

  const shown = services.filter((s) => s.title.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="rounded-md border bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold">Leistungskatalog</h2>
        <span className="text-xs text-muted-foreground">Klick fügt die Leistung zur Rechnung hinzu</span>
        <Input className="ml-auto h-8 w-56" placeholder="Suchen …" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <Button size="sm" variant={editing ? "default" : "ghost"} onClick={() => setEditing(!editing)}>
          {editing ? "Fertig" : "Katalog bearbeiten"}
        </Button>
      </div>
      {services.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Noch keine Leistungen gespeichert. Speichern Sie eine Position der Rechnung mit „☆ In Katalog“.
        </p>
      ) : editing ? (
        <div className="space-y-1">
          {shown.map((s) => (
            <div key={s.id} className="flex items-center gap-2">
              <Input className="h-8 w-20" type="number" value={s.quantity}
                onChange={(e) => void update(s.id, { quantity: Number(e.target.value) || 0 })} />
              <Input className="h-8 w-20" value={s.unit} onChange={(e) => void update(s.id, { unit: e.target.value })} />
              <Input className="h-8 flex-1" value={s.title} onChange={(e) => void update(s.id, { title: e.target.value })} />
              <Input className="h-8 w-28" type="number" step="0.01" value={s.unit_price}
                onChange={(e) => void update(s.id, { unit_price: Number(e.target.value) || 0 })} />
              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => void remove(s.id)}>✕</Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {shown.map((s) => (
            <button key={s.id} type="button"
              className="rounded-md border bg-background px-3 py-1.5 text-left text-xs hover:border-accent hover:bg-accent/10"
              onClick={() => onPick({
                id: newItemId(), kind: s.kind === "text" ? "text" : "position",
                quantity: Number(s.quantity), unit: s.unit, title: s.title, unitPrice: Number(s.unit_price),
              })}>
              <div className="font-medium">{s.title}</div>
              {s.kind !== "text" ? (
                <div className="text-muted-foreground">{s.quantity} {s.unit} · {eur(Number(s.unit_price))}</div>
              ) : <div className="text-muted-foreground">Textzeile</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export async function saveToCatalog(item: InvoiceItem): Promise<boolean> {
  if (!item.title.trim()) { toast.error("Bitte zuerst eine Bezeichnung eingeben."); return false; }
  const { error } = await supabase.from("leistungen").insert({
    title: item.title, unit: item.unit, quantity: item.quantity, unit_price: item.unitPrice, kind: item.kind,
  });
  if (error) { toast.error("Konnte nicht gespeichert werden."); return false; }
  toast.success("In den Leistungskatalog übernommen.");
  return true;
}
