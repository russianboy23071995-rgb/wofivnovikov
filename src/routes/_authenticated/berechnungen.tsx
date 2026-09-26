import { createFileRoute, Link } from "@tanstack/react-router";

import { AppShell, EmptyState, GlassCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { fmtDate, useOrders } from "@/lib/orders";
import { formatArea } from "@/lib/woflv/format";

export const Route = createFileRoute("/_authenticated/berechnungen")({
  head: () => pageHead("Berechnungen", "Ablage aller Wohnflächenberechnungen nach WoFlV."),
  component: CalcPage,
});

function CalcPage() {
  const { rows } = useOrders();
  const list = (rows ?? []).filter((r) => r.room_count > 0);
  return (
    <AppShell title="Berechnungen" subtitle="Wohn- und Nutzflächenberechnungen nach WoFlV">
      {rows && list.length === 0 ? (
        <EmptyState title="Noch keine Berechnungen" description="Sobald in einem Auftrag eine Excel-Datei eingelesen wurde, erscheint die Berechnung hier." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((r) => (
            <GlassCard key={r.id} className="glass-hover flex flex-col gap-3">
              <div>
                <p className="label-caps">{r.invoice_number ?? "Testauftrag"}</p>
                <p className="mt-1 font-display font-semibold">{r.address || "Ohne Adresse"}</p>
              </div>
              <div className="num grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                <div><div className="text-foreground">{r.room_count}</div>Räume</div>
                <div><div className="text-foreground">{formatArea(Number(r.living_area))}</div>Wohnfläche</div>
                <div><div className="text-foreground">{formatArea(Number(r.usable_area))}</div>Nutzfläche</div>
              </div>
              <div className="mt-auto flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{fmtDate(r.updated_at)}</span>
                <Button asChild size="sm" variant="outline">
                  <Link to="/auftrag/$id" params={{ id: r.id }}>Öffnen</Link>
                </Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </AppShell>
  );
}
