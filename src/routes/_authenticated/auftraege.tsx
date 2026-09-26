import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AppShell, GlassCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { createOrder, fmtDate, useOrders, type OrderRow } from "@/lib/orders";
import { formatArea } from "@/lib/woflv/format";

export const Route = createFileRoute("/_authenticated/auftraege")({
  head: () => pageHead("Aufträge", "Alle Aufträge verwalten: anlegen, öffnen, abschließen."),
  component: OrdersPage,
});

function OrdersPage() {
  const navigate = useNavigate();
  const { rows, setRows } = useOrders();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");

  async function add(authorized: boolean) {
    const id = await createOrder(authorized);
    if (id) void navigate({ to: "/auftrag/$id", params: { id } });
  }

  async function remove(row: OrderRow) {
    if (!confirm(`Auftrag „${row.address || "ohne Adresse"}" wirklich löschen?`)) return;
    const { error } = await supabase.from("auftraege").delete().eq("id", row.id);
    if (error) { toast.error("Löschen fehlgeschlagen."); return; }
    setRows((prev) => prev?.filter((r) => r.id !== row.id) ?? null);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (filter === "all" || (filter === "closed") === (r.status === "closed")) &&
        (!q || `${r.address} ${r.object_name} ${r.invoice_number ?? ""}`.toLowerCase().includes(q)),
    );
  }, [rows, query, filter]);

  return (
    <AppShell
      title="Aufträge"
      subtitle={rows ? `${rows.length} gespeichert` : "Wird geladen …"}
      actions={
        <>
          <Button variant="outline" onClick={() => void add(false)}>+ Testauftrag</Button>
          <Button onClick={() => void add(true)}>+ Autorisierter Auftrag</Button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {([["all", "Alle"], ["open", "Offen"], ["closed", "Abgeschlossen"]] as const).map(([v, l]) => (
          <Button key={v} size="sm" variant={filter === v ? "default" : "ghost"} className="rounded-full" onClick={() => setFilter(v)}>
            {l}
          </Button>
        ))}
        <Input className="ml-auto w-72" placeholder="Adresse oder Rechnungs-Nr. suchen …" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <GlassCard className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left">
            <tr className="border-b border-border">
              {["Rechnungs-Nr.", "Objektadresse", "Räume", "Wohnfläche", "Nutzfläche", "Status", "Bearbeitet", ""].map((h, i) => (
                <th key={i} className={`label-caps px-4 py-3 ${i >= 2 && i <= 4 ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.id} className="border-b border-border/60 last:border-0 hover:bg-accent/40">
                <td className="num px-4 py-3 font-mono text-xs">
                  {row.invoice_number ?? <span className="text-muted-foreground">Test</span>}
                </td>
                <td className="px-4 py-3 font-medium">
                  <Link to="/auftrag/$id" params={{ id: row.id }} className="hover:underline">
                    {row.address || "Neuer Auftrag (ohne Adresse)"}
                  </Link>
                </td>
                <td className="num px-4 py-3 text-right">{row.room_count}</td>
                <td className="num px-4 py-3 text-right">{formatArea(Number(row.living_area))}</td>
                <td className="num px-4 py-3 text-right">{formatArea(Number(row.usable_area))}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${row.status === "closed" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    {row.status === "closed" ? "abgeschlossen" : "offen"}
                  </span>
                </td>
                <td className="num px-4 py-3 text-muted-foreground">{fmtDate(row.updated_at)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link to="/auftrag/$id" params={{ id: row.id }}>Berechnung</Link>
                  </Button>
                  {row.status === "closed" ? (
                    <Button asChild size="sm" variant="outline" className="ml-1">
                      <Link to="/rechnung/$id" params={{ id: row.id }}>Rechnung</Link>
                    </Button>
                  ) : null}
                  {row.invoice_number ? null : (
                    <Button size="sm" variant="ghost" className="ml-1 text-destructive" onClick={() => void remove(row)}>Löschen</Button>
                  )}
                </td>
              </tr>
            ))}
            {rows && filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">Keine Aufträge gefunden.</td></tr>
            ) : null}
          </tbody>
        </table>
      </GlassCard>
    </AppShell>
  );
}
