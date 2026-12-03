import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { InvoiceEditor, PreviewAside } from "@/components/invoice/InvoiceEditor";
import { OrderSteps } from "@/components/workflow/OrderSteps";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { computeTotals, eur, normalizeInvoice, type Invoice } from "@/lib/invoice/invoice";

export const Route = createFileRoute("/_authenticated/angebot/$id")({
  head: () => ({
    meta: [
      { title: "Angebot bearbeiten – NOVIKOV | PLAN & MAß" },
      { name: "description", content: "Angebot nach Rechnungsvorlage schreiben und als PDF exportieren." },
      { property: "og:title", content: "Angebot bearbeiten – NOVIKOV | PLAN & MAß" },
      { property: "og:description", content: "Angebot nach Rechnungsvorlage schreiben und als PDF exportieren." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OfferPage,
});

function OfferPage() {
  const { id } = Route.useParams();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const loaded = useRef(false);

  useEffect(() => {
    loaded.current = false;
    void (async () => {
      const { data, error } = await supabase.from("angebote").select("data,offer_number").eq("id", id).maybeSingle();
      if (error || !data) {
        toast.error("Angebot nicht gefunden.");
        return;
      }
      setInvoiceNumber(data.offer_number);
      const inv = normalizeInvoice(data.data, null);
      if (!data.data || !(data.data as { items?: unknown }).items) inv.paymentDays = 30;
      setInvoice(inv);
      loaded.current = true;
    })();
  }, [id]);

  useEffect(() => {
    if (!invoice || !loaded.current) return;
    setSaving("saving");
    const t = setTimeout(async () => {
      const { error } = await supabase
        .from("angebote")
        .update({ data: invoice as unknown as NonNullable<Json>, offer_number: invoiceNumber ?? "" })
        .eq("id", id);
      setSaving(error ? "idle" : "saved");
      if (error) toast.error("Angebot konnte nicht gespeichert werden.");
    }, 700);
    return () => clearTimeout(t);
  }, [invoice, invoiceNumber, id]);

  if (!invoice) return <div className="p-8 text-sm text-muted-foreground">Lädt …</div>;

  const t = computeTotals(invoice);
  const numLabel = invoiceNumber ?? "";

  return (
    <div className="min-h-screen bg-background">
      <header className="no-print sticky top-0 z-20 border-b bg-card">
        <div className="mx-auto flex max-w-[2560px] flex-wrap items-center gap-3 px-4 py-2">
          <Button asChild variant="ghost" size="sm"><Link to="/dashboard">⌂ Dashboard</Link></Button>
          {invoice.orderId ? null : <Button asChild variant="ghost" size="sm"><Link to="/anschreiben">← Anschreiben</Link></Button>}
          <div className="font-display text-sm font-semibold">Angebot {numLabel}</div>
          <div className="truncate text-xs text-muted-foreground">{invoice.recipientName}</div>
          <OrderSteps orderId={invoice.orderId} offerId={id} active="angebot" />
          <div className="ml-auto text-xs text-muted-foreground">
            {saving === "saving" ? "Wird gespeichert …" : saving === "saved" ? "Gespeichert" : ""}
          </div>
          <div className="text-sm font-semibold">Gesamt: {eur(t.total)}</div>
          <Button size="sm" onClick={() => window.print()}>PDF erstellen</Button>
          {invoice.orderId ? (
            <Button asChild size="sm" variant="outline"><Link to="/auftrag/$id" params={{ id: invoice.orderId }}>Weiter zur Berechnung →</Link></Button>
          ) : null}
        </div>
      </header>

      <main className="app-main mx-auto flex max-w-[2560px] gap-4 p-4">
        <section className="no-print flex min-w-0 flex-1 flex-col gap-4">
          <InvoiceEditor
            invoice={invoice}
            onChange={setInvoice}
            mode="offer"
            numberField={
              <div><Label>Angebotsnummer</Label>
                <Input value={numLabel} onChange={(e) => setInvoiceNumber(e.target.value)} /></div>
            }
          />
        </section>
        <PreviewAside>
          <InvoiceDocument invoice={invoice} invoiceNumber={invoiceNumber || "—"} mode="offer" />
        </PreviewAside>
      </main>
    </div>
  );
}
