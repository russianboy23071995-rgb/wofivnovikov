import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ServiceCatalog, saveToCatalog } from "@/components/invoice/ServiceCatalog";
import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  computeTotals,
  eur,
  newItemId,
  normalizeInvoice,
  positionTotal,
  type Invoice,
  type InvoiceItem,
} from "@/lib/invoice/invoice";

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
  const [address, setAddress] = useState("");
  const [catalogKey, setCatalogKey] = useState(0);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const loaded = useRef(false);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase
        .from("angebote")
        .select("data,offer_number")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) { toast.error("Angebot nicht gefunden."); return; }
      setInvoiceNumber(data.offer_number);
      const inv = normalizeInvoice(data.data, null);
      if (!data.data || !(data.data as { items?: unknown }).items) inv.paymentDays = 30;
      setInvoice(inv);
      setAddress(inv.recipientName);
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

  const set = (p: Partial<Invoice>) => setInvoice({ ...invoice, ...p });
  const setItem = (itemId: string, p: Partial<InvoiceItem>) =>
    set({ items: invoice.items.map((i) => (i.id === itemId ? { ...i, ...p } : i)) });
  const move = (idx: number, dir: -1 | 1) => {
    const items = [...invoice.items];
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    const tmp = items[idx]!;
    items[idx] = items[j]!;
    items[j] = tmp;
    set({ items });
  };
  const t = computeTotals(invoice);
  const numLabel = invoiceNumber ?? "";

  return (
    <div className="min-h-screen bg-background">
      <header className="no-print sticky top-0 z-20 border-b bg-card">
        <div className="mx-auto flex max-w-[2560px] items-center gap-3 px-4 py-2">
          <Button asChild variant="ghost" size="sm"><Link to="/dashboard">⌂ Dashboard</Link></Button>
          <Button asChild variant="ghost" size="sm"><Link to="/anschreiben">← Anschreiben</Link></Button>
          <div className="font-display text-sm font-semibold">Angebot {numLabel}</div>
          <div className="truncate text-xs text-muted-foreground">{address}</div>
          <div className="ml-auto text-xs text-muted-foreground">
            {saving === "saving" ? "Wird gespeichert …" : saving === "saved" ? "Gespeichert" : ""}
          </div>
          <div className="text-sm font-semibold">Gesamt: {eur(t.total)}</div>
          <Button size="sm" onClick={() => window.print()}>PDF erstellen</Button>
        </div>
      </header>

      <main className="app-main mx-auto flex max-w-[2560px] gap-4 p-4">
        <section className="no-print flex min-w-0 flex-1 flex-col gap-4">
          <div className="grid gap-4 rounded-md border bg-card p-4 md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Angebotsempfänger</h2>
              <div><Label>Empfänger</Label>
                <Input value={invoice.recipientName} placeholder="z.H. Herrn Max Mustermann"
                  onChange={(e) => set({ recipientName: e.target.value })} /></div>
              <div><Label>Adresse</Label>
                <Textarea rows={3} value={invoice.recipientAddress} placeholder={"Straße Nr.\nPLZ Ort"}
                  onChange={(e) => set({ recipientAddress: e.target.value })} /></div>
            </div>
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Angebotsdaten</h2>
              <div><Label>Kundennummer</Label>
                <Input value={invoice.customerNumber} onChange={(e) => set({ customerNumber: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Angebotsdatum</Label>
                  <Input value={invoice.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} /></div>
                <div><Label>Gültigkeit (Tage)</Label>
                  <Input type="number" value={invoice.paymentDays}
                    onChange={(e) => set({ paymentDays: Number(e.target.value) || 0 })} /></div>
              </div>
              <div><Label>Angebotsnummer</Label>
                <Input value={numLabel} onChange={(e) => setInvoiceNumber(e.target.value)} /></div>
            </div>
          </div>

          <ServiceCatalog key={catalogKey} onPick={(item) => set({ items: [...invoice.items, item] })} />

          <div className="rounded-md border bg-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="text-sm font-semibold">Leistungen</h2>
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" onClick={() => set({ items: [...invoice.items,
                  { id: newItemId(), kind: "position", quantity: 1, unit: "St.", title: "", unitPrice: 0 }] })}>
                  + Position</Button>
                <Button size="sm" variant="ghost" onClick={() => set({ items: [...invoice.items,
                  { id: newItemId(), kind: "text", quantity: 0, unit: "", title: "", unitPrice: 0 }] })}>
                  + Textzeile</Button>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="w-20 pb-1">Menge</th><th className="w-20 pb-1">Einheit</th>
                  <th className="pb-1">Bezeichnung</th><th className="w-32 pb-1">Einzelpreis €</th>
                  <th className="w-20 pb-1">Optional</th>
                  <th className="w-28 pb-1 text-right">Gesamt</th><th className="w-44" />
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((it, idx) => (
                  <tr key={it.id} className="border-t">
                    {it.kind === "position" ? (
                      <>
                        <td className="py-1 pr-2"><Input type="number" step="0.25" value={it.quantity}
                          onChange={(e) => setItem(it.id, { quantity: Number(e.target.value) || 0 })} /></td>
                        <td className="py-1 pr-2"><Input value={it.unit} list="inv-units"
                          onChange={(e) => setItem(it.id, { unit: e.target.value })} /></td>
                      </>
                    ) : (
                      <td colSpan={2} className="py-1 pr-2 text-xs text-muted-foreground">Textzeile</td>
                    )}
                    <td className="py-1 pr-2"><Input value={it.title}
                      onChange={(e) => setItem(it.id, { title: e.target.value })} /></td>
                    <td className="py-1 pr-2">{it.kind === "position" ? (
                      <Input type="number" step="0.01" value={it.unitPrice}
                        onChange={(e) => setItem(it.id, { unitPrice: Number(e.target.value) || 0 })} />) : null}</td>
                    <td className="py-1 pr-2">{it.kind === "position" ? (
                      <Checkbox aria-label={`Position ${idx + 1} optional`} checked={it.optional === true}
                        onCheckedChange={(checked) => setItem(it.id, { optional: checked === true })} />
                    ) : null}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">
                      {positionTotal(it) === null ? "" : eur(positionTotal(it) ?? 0)}</td>
                    <td className="py-1 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" title="In Leistungskatalog speichern"
                        onClick={async () => { if (await saveToCatalog(it)) setCatalogKey((k) => k + 1); }}>☆ In Katalog</Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => move(idx, -1)}>↑</Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => move(idx, 1)}>↓</Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive"
                        onClick={() => set({ items: invoice.items.filter((i) => i.id !== it.id) })}>✕</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="inv-units"><option value="St." /><option value="h" /><option value="m²" /><option value="pauschal" /></datalist>
          </div>

          <div className="grid gap-4 rounded-md border bg-card p-4 md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Nachlass auf Netto</h2>
              <div className="flex gap-2">
                {([["none", "Kein"], ["percent", "Prozentual %"], ["absolute", "Absolut €"]] as const).map(([v, l]) => (
                  <Button key={v} size="sm" variant={invoice.discountType === v ? "default" : "outline"}
                    onClick={() => set({ discountType: v })}>{l}</Button>
                ))}
              </div>
              {invoice.discountType !== "none" ? (
                <div className="grid grid-cols-[120px_1fr] gap-3">
                  <div><Label>{invoice.discountType === "percent" ? "Prozent" : "Betrag €"}</Label>
                    <Input type="number" step="0.01" value={invoice.discountValue}
                      onChange={(e) => set({ discountValue: Number(e.target.value) || 0 })} /></div>
                  <div><Label>Bezeichnung</Label>
                    <Input value={invoice.discountLabel} onChange={(e) => set({ discountLabel: e.target.value })} /></div>
                </div>
              ) : null}
              <div className="w-32"><Label>MwSt. %</Label>
                <Input type="number" value={invoice.vatRate}
                  onChange={(e) => set({ vatRate: Number(e.target.value) || 0 })} /></div>
            </div>
            <div className="space-y-1 self-end text-sm tabular-nums">
              <Row l="Zwischensumme" v={eur(t.subtotal)} />
              {t.discount > 0 ? <Row l="Nachlass" v={`− ${eur(t.discount)}`} /> : null}
              <Row l="Nettosumme" v={eur(t.net)} />
              <Row l={`${invoice.vatRate}% MwSt.`} v={eur(t.vat)} />
              <div className="border-t pt-1 font-semibold"><Row l="Gesamtbetrag" v={eur(t.total)} /></div>
            </div>
          </div>
        </section>

        <aside className="print-area sticky top-16 h-[calc(100vh-5rem)] w-[480px] shrink-0 overflow-auto rounded-md border bg-muted/40 p-3">
          <div className="doc-scale" style={{ transform: "scale(0.53)" }}>
            <InvoiceDocument invoice={invoice} invoiceNumber={invoiceNumber || "—"} mode="offer" />
          </div>
        </aside>
      </main>
    </div>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between"><span>{l}</span><span>{v}</span></div>;
}
