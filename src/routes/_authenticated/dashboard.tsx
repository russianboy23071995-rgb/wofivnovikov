import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";

import { AppShell, GlassCard, KpiCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { createOrder, fmtDate, invoiceTotal, useOrders } from "@/lib/orders";
import { eur } from "@/lib/invoice/invoice";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Überblick über alle Aufträge, Berechnungen und Rechnungen."),
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const { rows } = useOrders();
  const list = rows ?? [];
  const open = list.filter((r) => r.status !== "closed");
  const closed = list.filter((r) => r.status === "closed");
  const invoiced = list.filter((r) => r.invoice_number);
  const year = new Date().getFullYear();
  const revenue = closed
    .filter((r) => r.closed_at && new Date(r.closed_at).getFullYear() === year)
    .reduce((s, r) => s + invoiceTotal(r), 0);

  async function add(authorized: boolean) {
    const id = await createOrder(authorized);
    if (id) void navigate({ to: "/auftrag/$id", params: { id } });
  }

  return (
    <AppShell
      title="Dashboard"
      subtitle="Alle Aufträge auf einen Blick"
      actions={
        <>
          <Button variant="outline" onClick={() => void add(false)}>+ Testauftrag</Button>
          <Button onClick={() => void add(true)}>+ Autorisierter Auftrag</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Offene Aufträge" value={String(open.length)} hint="in Bearbeitung" />
        <KpiCard label="Abgeschlossen" value={String(closed.length)} hint="insgesamt" />
        <KpiCard label="Rechnungsnummern" value={String(invoiced.length)} hint="vergeben" />
        <KpiCard label={`Umsatz ${year}`} value={eur(revenue).replace("-   EUR", "0,00 EUR")} hint="brutto, abgeschlossene Aufträge" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <OrderList title="Offene Aufträge" rows={open.slice(0, 8)} empty="Keine offenen Aufträge." />
        <OrderList title="Zuletzt abgeschlossen" rows={closed.slice(0, 8)} empty="Noch nichts abgeschlossen." invoice />
      </div>
    </AppShell>
  );
}

function OrderList({
  title,
  rows,
  empty,
  invoice,
}: {
  title: string;
  rows: ReturnType<typeof useOrders>["rows"] & object;
  empty: string;
  invoice?: boolean;
}) {
  return (
    <GlassCard>
      <div className="mb-4 flex items-end justify-between">
        <p className="label-caps">{title}</p>
        <Link to="/auftraege" className="text-xs text-muted-foreground hover:text-foreground">Alle anzeigen →</Link>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="divide-y divide-border">
          {rows.map((r) => (
            <Link
              key={r.id}
              to={invoice ? "/rechnung/$id" : "/auftrag/$id"}
              params={{ id: r.id }}
              className="flex items-center gap-3 py-2.5 text-sm hover:opacity-70"
            >
              <span className="num w-24 shrink-0 font-mono text-xs text-muted-foreground">
                {r.invoice_number ?? "Test"}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{r.address || "Ohne Adresse"}</span>
              <span className="num text-xs text-muted-foreground">
                {invoice ? eur(invoiceTotal(r)) : fmtDate(r.updated_at)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
