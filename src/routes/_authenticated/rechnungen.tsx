import { createFileRoute, Link } from "@tanstack/react-router";
import * as XLSX from "xlsx";

import { AppShell, EmptyState, GlassCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { eur } from "@/lib/invoice/invoice";
import { fmtDate, invoiceTotal, useOrders } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/rechnungen")({
  head: () => pageHead("Rechnungen", "Alle Rechnungen mit fortlaufender Rechnungsnummer."),
  component: InvoicesPage,
});

function InvoicesPage() {
  const { rows } = useOrders();
  const list = (rows ?? [])
    .filter((r) => r.invoice_number)
    .sort((a, b) => (a.invoice_number! < b.invoice_number! ? 1 : -1));

  function exportRegister() {
    const asc = [...list].reverse();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Rechnungsnummer", "Vergeben am", "Objektadresse", "Bezeichnung", "Status", "Abgeschlossen am", "Gesamtbetrag (EUR)"],
      ...asc.map((r) => [
        r.invoice_number, fmtDate(r.invoice_assigned_at), r.address, r.object_name,
        r.status === "closed" ? "abgeschlossen" : "offen", r.closed_at ? fmtDate(r.closed_at) : "", invoiceTotal(r),
      ]),
    ]);
    sheet["!cols"] = [{ wch: 16 }, { wch: 12 }, { wch: 45 }, { wch: 25 }, { wch: 14 }, { wch: 16 }, { wch: 18 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Rechnungsnummern");
    XLSX.writeFile(book, `Rechnungsnummern_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <AppShell
      title="Rechnungen"
      subtitle="Fortlaufende Rechnungsnummern"
      actions={<Button variant="outline" onClick={exportRegister}>Rechnungsliste (Excel)</Button>}
    >
      {rows && list.length === 0 ? (
        <EmptyState title="Noch keine Rechnungen" description="Autorisierte Aufträge erhalten automatisch eine Rechnungsnummer." />
      ) : (
        <GlassCard className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left">
              <tr className="border-b border-border">
                {["Rechnungs-Nr.", "Objektadresse", "Vergeben", "Status", "Gesamtbetrag", ""].map((h, i) => (
                  <th key={i} className={`label-caps px-4 py-3 ${i === 4 ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0 hover:bg-accent/40">
                  <td className="num px-4 py-3 font-mono text-xs">{r.invoice_number}</td>
                  <td className="px-4 py-3 font-medium">{r.address || "Ohne Adresse"}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{fmtDate(r.invoice_assigned_at)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.status === "closed" ? "abgeschlossen" : "offen"}</td>
                  <td className="num px-4 py-3 text-right">{r.status === "closed" ? eur(invoiceTotal(r)) : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    {r.status === "closed" ? (
                      <Button asChild size="sm" variant="outline"><Link to="/rechnung/$id" params={{ id: r.id }}>Rechnung öffnen</Link></Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">nach Abschluss</span>
                    )}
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
