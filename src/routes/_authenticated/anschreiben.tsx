import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AppShell, EmptyState, GlassCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { computeTotals, emptyInvoice, eur, normalizeInvoice } from "@/lib/invoice/invoice";

export const Route = createFileRoute("/_authenticated/anschreiben")({
  head: () => pageHead("Anschreiben", "Angebote nach Rechnungsvorlage schreiben und exportieren."),
  component: AnschreibenPage,
});

type Row = { id: string; offer_number: string; data: unknown; updated_at: string };

function nextNumber(rows: Row[]): string {
  const yy = String(new Date().getFullYear()).slice(2);
  const max = rows.reduce((m, r) => {
    const x = r.offer_number.match(new RegExp(`^AN-${yy}-(\\d+)$`));
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return `AN-${yy}-${String(max + 1).padStart(4, "0")}`;
}

function AnschreibenPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = async () => {
    const { data, error } = await supabase.from("angebote").select("id,offer_number,data,updated_at").order("updated_at", { ascending: false });
    if (error) toast.error("Angebote konnten nicht geladen werden.");
    setRows((data as Row[]) ?? []);
  };
  useEffect(() => { void load(); }, []);

  const create = async () => {
    const inv = { ...emptyInvoice(null), paymentDays: 30, items: [] };
    const { data, error } = await supabase.from("angebote")
      .insert({ offer_number: nextNumber(rows ?? []), data: inv as never }).select("id").single();
    if (error || !data) { toast.error("Angebot konnte nicht angelegt werden."); return; }
    void navigate({ to: "/angebot/$id", params: { id: data.id } });
  };
  const remove = async (id: string) => {
    if (!confirm("Angebot wirklich löschen?")) return;
    await supabase.from("angebote").delete().eq("id", id);
    void load();
  };

  return (
    <AppShell title="Anschreiben" subtitle="Angebote auf Basis Ihrer Rechnungsvorlage"
      actions={<Button onClick={create}>+ Neues Angebot</Button>}>
      {rows && rows.length === 0 ? (
        <EmptyState title="Noch keine Angebote" description="Legen Sie Ihr erstes Angebot an – Layout wie Ihre Rechnung."
          action={<Button onClick={create}>+ Neues Angebot</Button>} />
      ) : (
        <GlassCard>
          <div className="label-caps mb-3">Vorlage: Angebot</div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr><th className="pb-2">Nummer</th><th>Empfänger</th><th>Datum</th><th className="text-right">Gesamt</th><th /></tr>
            </thead>
            <tbody>
              {(rows ?? []).map((r) => {
                const inv = normalizeInvoice(r.data, null);
                return (
                  <tr key={r.id} className="border-t">
                    <td className="py-2 font-mono">{r.offer_number || "—"}</td>
                    <td>{inv.recipientName || "—"}</td>
                    <td>{inv.invoiceDate}</td>
                    <td className="num text-right">{eur(computeTotals(inv).total)}</td>
                    <td className="text-right">
                      <Button asChild size="sm" variant="ghost"><Link to="/angebot/$id" params={{ id: r.id }}>Öffnen</Link></Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove(r.id)}>Löschen</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </GlassCard>
      )}
    </AppShell>
  );
}
