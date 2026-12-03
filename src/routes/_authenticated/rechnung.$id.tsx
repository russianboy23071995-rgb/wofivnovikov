import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { InvoiceEditor, PreviewAside } from "@/components/invoice/InvoiceEditor";
import { WorkflowHeader } from "@/components/workflow/WorkflowHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  computeTotals,
  eur,
  itemsFromOffer,
  newItemId,
  defaultCustomerNumber,
  normalizeInvoice,
  type Invoice,
  type InvoiceItem,
} from "@/lib/invoice/invoice";
import { normalizeProject } from "@/lib/woflv/project";
import { authorizeOrder, loadOffer, type OfferSummary } from "@/lib/workflow";

export const Route = createFileRoute("/_authenticated/rechnung/$id")({
  head: () => ({
    meta: [
      { title: "Rechnung bearbeiten – NOVIKOV | PLAN & MAß" },
      { name: "description", content: "Rechnung zum abgeschlossenen Auftrag bearbeiten und als PDF erstellen." },
      { property: "og:title", content: "Rechnung bearbeiten – NOVIKOV | PLAN & MAß" },
      { property: "og:description", content: "Rechnung zum abgeschlossenen Auftrag bearbeiten und als PDF erstellen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvoicePage,
});

function InvoicePage() {
  const { id } = Route.useParams();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [offer, setOffer] = useState<OfferSummary | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [converting, setConverting] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    loaded.current = false;
    void (async () => {
      const { data, error } = await supabase
        .from("auftraege")
        .select("invoice,invoice_number,address,data")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) {
        toast.error("Auftrag nicht gefunden.");
        return;
      }
      setInvoiceNumber(data.invoice_number);
      setAddress(data.address);
      const project = normalizeProject(data.data);
      const linked = project.offerId ? await loadOffer(project.offerId) : null;
      setOffer(linked);
      let inv = normalizeInvoice(data.invoice, data.invoice_number);
      const fresh = !data.invoice || !Array.isArray((data.invoice as { items?: unknown }).items);
      if (fresh) {
        // Erste Rechnung: Empfänger und Positionen aus dem Angebot bzw. Auftrag übernehmen.
        const src = linked?.invoice;
        inv = {
          ...inv,
          recipientName: src?.recipientName || project.info.customerName || "",
          recipientAddress: src?.recipientAddress || project.info.customerAddress || "",
          subjectLine: src?.subjectLine ?? "",
          ...(src ? { items: itemsFromOffer(src), discountType: src.discountType, discountValue: src.discountValue, discountLabel: src.discountLabel } : {}),
          ...(linked ? { offerRef: `${linked.number} vom ${linked.invoice.invoiceDate}` } : {}),
        };
        if (src) toast.success(`Positionen aus Angebot ${linked!.number} übernommen.`);
      }
      setInvoice(inv);
      loaded.current = true;
    })();
  }, [id]);

  useEffect(() => {
    if (!invoice || !loaded.current) return;
    setSaving("saving");
    const t = setTimeout(async () => {
      const { error } = await supabase
        .from("auftraege")
        .update({ invoice: invoice as unknown as NonNullable<Json> })
        .eq("id", id);
      setSaving(error ? "idle" : "saved");
      if (error) toast.error("Rechnung konnte nicht gespeichert werden.");
    }, 700);
    return () => clearTimeout(t);
  }, [invoice, id]);

  if (!invoice) return <div className="p-8 text-sm text-muted-foreground">Lädt …</div>;

  const t = computeTotals(invoice);
  const numLabel = invoiceNumber ?? "(Testauftrag – keine Nummer)";

  /** Testauftrag → richtiger Auftrag: fortlaufende Rechnungsnummer vergeben (nicht umkehrbar). */
  async function convert() {
    if (
      !confirm(
        "Testauftrag in einen richtigen Auftrag umwandeln?\n\nEs wird sofort die nächste fortlaufende Rechnungsnummer vergeben. Das kann nicht rückgängig gemacht werden, und der Auftrag kann danach nicht mehr gelöscht werden.",
      )
    )
      return;
    setConverting(true);
    const number = await authorizeOrder(id);
    setConverting(false);
    if (!number) return;
    setInvoiceNumber(number);
    setInvoice((prev) => (prev && !prev.customerNumber ? { ...prev, customerNumber: defaultCustomerNumber(number) } : prev));
  }

  function printInvoice() {
    if (!invoiceNumber && !confirm("Testauftrag ohne Rechnungsnummer – trotzdem als Entwurf drucken?")) return;
    window.print();
  }

  /** Eventualposition aus dem Angebot (mit ihren Erläuterungen) als beauftragte Position anhängen. */
  function addFromOffer(index: number) {
    if (!offer || !invoice) return;
    const src = offer.invoice.items;
    const add: InvoiceItem[] = [{ ...src[index]!, id: newItemId(), optional: false }];
    for (let i = index + 1; i < src.length && src[i]!.kind === "text"; i++) add.push({ ...src[i]!, id: newItemId() });
    setInvoice({ ...invoice, items: [...invoice.items, ...add] });
  }

  const offerPanel = offer ? (
    <div className="rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">Angebot {offer.number}</h2>
        <span className="text-xs text-muted-foreground">vom {offer.invoice.invoiceDate} · {eur(computeTotals(offer.invoice).total)} brutto</span>
        <Button asChild size="sm" variant="ghost" className="ml-auto"><Link to="/angebot/$id" params={{ id: offer.id }}>Angebot öffnen</Link></Button>
        <Button size="sm" variant="outline"
          onClick={() => {
            if (!confirm("Alle Rechnungspositionen durch die Positionen des Angebots ersetzen?")) return;
            setInvoice({ ...invoice, items: itemsFromOffer(offer.invoice) });
          }}>Positionen neu übernehmen</Button>
      </div>
      {offer.invoice.items.some((i) => i.kind === "position" && i.optional) ? (
        <div className="mt-3 space-y-1">
          <div className="text-xs font-medium text-muted-foreground">Eventualpositionen aus dem Angebot – bei Beauftragung übernehmen:</div>
          {offer.invoice.items.map((it, idx) =>
            it.kind === "position" && it.optional ? (
              <div key={it.id} className="flex items-center gap-2 text-sm">
                <span className="truncate">{it.title || "(ohne Bezeichnung)"}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{it.quantity} {it.unit} × {eur(it.unitPrice)}</span>
                <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" onClick={() => addFromOffer(idx)}>+ in Rechnung</Button>
              </div>
            ) : null,
          )}
        </div>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">Zusätzliche Leistungen, die nach dem Angebot dazugekommen sind, einfach unten mit „+ Position“ ergänzen.</p>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-background">
      <WorkflowHeader
        title={`Rechnung ${invoiceNumber ?? "(Testauftrag)"}`}
        subtitle={[saving === "saving" ? "Wird gespeichert …" : saving === "saved" ? "Gespeichert" : "", address].filter(Boolean).join(" · ")}
        orderId={id}
        offerId={offer?.id}
        active="rechnung"
        actions={
          <>
            <div className="text-sm font-semibold tabular-nums">{eur(t.total)}</div>
            {invoiceNumber ? null : (
              <Button size="sm" variant="outline" disabled={converting} onClick={() => void convert()}>
                In richtigen Auftrag umwandeln
              </Button>
            )}
            <Button size="sm" onClick={printInvoice}>PDF erstellen</Button>
          </>
        }
      />

      <main className="app-main mx-auto flex max-w-[2560px] gap-4 p-4">
        <section className="no-print flex min-w-0 flex-1 flex-col gap-4">
          {invoiceNumber ? null : (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-400/70 bg-amber-50 p-4 text-sm dark:bg-amber-950/20">
              <div>
                <div className="font-semibold">Testauftrag – noch keine Rechnungsnummer</div>
                <div className="text-xs text-muted-foreground">
                  Wenn die Rechnung gestellt werden soll, wandeln Sie den Auftrag um. Dabei wird die nächste fortlaufende Rechnungsnummer vergeben.
                </div>
              </div>
              <Button className="ml-auto" disabled={converting} onClick={() => void convert()}>
                {converting ? "Wird vergeben …" : "In richtigen Auftrag umwandeln"}
              </Button>
            </div>
          )}
          <InvoiceEditor
            invoice={invoice}
            onChange={setInvoice}
            mode="invoice"
            beforeItems={offerPanel}
            numberField={<div><Label>Rechnungsnummer</Label><Input value={numLabel} disabled /></div>}
          />
        </section>
        <PreviewAside>
          <InvoiceDocument invoice={invoice} invoiceNumber={invoiceNumber ?? "—"} />
        </PreviewAside>
      </main>
    </div>
  );
}
