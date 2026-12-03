/** Gemeinsamer Editor für Angebot und Rechnung: Empfänger, Positionen mit Erläuterungen,
 *  Eventualpositionen, Nachlass, Anmerkungen. Eingabefelder wachsen mit dem Text. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from "react";

import { ServiceCatalog, saveToCatalog } from "@/components/invoice/ServiceCatalog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  computeTotals,
  DEFAULT_OFFER_NOTES,
  eur,
  newItemId,
  optionalTotal,
  positionTotal,
  type Invoice,
  type InvoiceItem,
} from "@/lib/invoice/invoice";
import { cn } from "@/lib/utils";

/** Textfeld, das mit dem Inhalt in der Höhe wächst. */
export function AutoTextarea({ className, value, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      className={cn(
        "w-full resize-none overflow-hidden rounded-md border border-input bg-background px-3 py-2 text-sm leading-relaxed shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}

interface Props {
  invoice: Invoice;
  onChange: (next: Invoice) => void;
  mode: "offer" | "invoice";
  /** Feld für Angebots-/Rechnungsnummer. */
  numberField: ReactNode;
  /** Zusätzlicher Bereich über den Positionen (z. B. Übernahme aus dem Angebot). */
  beforeItems?: ReactNode;
}

const blankPosition = (): InvoiceItem => ({ id: newItemId(), kind: "position", quantity: 1, unit: "St.", title: "", unitPrice: 0 });
const blankText = (): InvoiceItem => ({ id: newItemId(), kind: "text", quantity: 0, unit: "", title: "", unitPrice: 0 });

export function InvoiceEditor({ invoice, onChange, mode, numberField, beforeItems }: Props) {
  const [catalogKey, setCatalogKey] = useState(0);
  const offer = mode === "offer";
  const set = (p: Partial<Invoice>) => onChange({ ...invoice, ...p });
  const setItem = (itemId: string, p: Partial<InvoiceItem>) =>
    set({ items: invoice.items.map((i) => (i.id === itemId ? { ...i, ...p } : i)) });
  const insertAfter = (idx: number, item: InvoiceItem) => {
    const items = [...invoice.items];
    items.splice(idx + 1, 0, item);
    set({ items });
  };
  const move = (idx: number, dir: -1 | 1) => {
    const items = [...invoice.items];
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    [items[idx], items[j]] = [items[j]!, items[idx]!];
    set({ items });
  };
  const t = computeTotals(invoice);
  let pos = 0;

  return (
    <>
      <div className="grid gap-4 rounded-md border bg-card p-4 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">{offer ? "Angebotsempfänger" : "Rechnungsempfänger"}</h2>
          <div>
            <Label>Empfänger</Label>
            <Input value={invoice.recipientName} placeholder="z.H. Herrn Max Mustermann" onChange={(e) => set({ recipientName: e.target.value })} />
          </div>
          <div>
            <Label>{offer ? "Adresse" : "Rechnungsadresse"}</Label>
            <Textarea rows={3} value={invoice.recipientAddress} placeholder={"Straße Nr.\nPLZ Ort"} onChange={(e) => set({ recipientAddress: e.target.value })} />
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">{offer ? "Angebotsdaten" : "Rechnungsdaten"}</h2>
          <div>
            <Label>Kundennummer</Label>
            <Input value={invoice.customerNumber} onChange={(e) => set({ customerNumber: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{offer ? "Angebotsdatum" : "Rechnungsdatum"}</Label>
              <Input value={invoice.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} />
            </div>
            <div>
              <Label>{offer ? "Gültigkeit (Tage)" : "Zahlungsziel (Tage)"}</Label>
              <Input type="number" value={invoice.paymentDays} onChange={(e) => set({ paymentDays: Number(e.target.value) || 0 })} />
            </div>
          </div>
          {numberField}
          <div>
            <Label>Betreff-Zusatz (Objekt / Leistung)</Label>
            <Input value={invoice.subjectLine ?? ""} placeholder="Objekt: Musterweg 1, Hamburg – Wohnflächenberechnung" onChange={(e) => set({ subjectLine: e.target.value })} />
          </div>
          {!offer ? (
            <div>
              <Label>Bezug Angebot</Label>
              <Input value={invoice.offerRef ?? ""} placeholder="AN-26-0001 vom 01.12.2026" onChange={(e) => set({ offerRef: e.target.value })} />
            </div>
          ) : null}
        </div>
      </div>

      {beforeItems}

      <ServiceCatalog key={catalogKey} onPick={(item) => set({ items: [...invoice.items, item] })} />

      <div className="rounded-md border bg-card p-4">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-sm font-semibold">Leistungen</h2>
          <span className="text-xs text-muted-foreground">Eventualpositionen zählen nicht zum Gesamtbetrag.</span>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={() => set({ items: [...invoice.items, blankPosition()] })}>+ Position</Button>
            <Button size="sm" variant="ghost" onClick={() => set({ items: [...invoice.items, blankText()] })}>+ Textzeile</Button>
          </div>
        </div>
        <div className="space-y-2">
          {invoice.items.length === 0 ? <p className="text-xs text-muted-foreground">Noch keine Positionen.</p> : null}
          {invoice.items.map((it, idx) => {
            const actions = (
              <div className="flex shrink-0 items-center">
                {it.kind === "position" ? (
                  <>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" title="Erläuterungstext unter dieser Position einfügen"
                      onClick={() => insertAfter(idx, blankText())}>+ Erläuterung</Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" title="In Leistungskatalog speichern"
                      onClick={async () => { if (await saveToCatalog(it)) setCatalogKey((k) => k + 1); }}>☆ Katalog</Button>
                  </>
                ) : null}
                <Button size="icon" variant="ghost" className="h-7 w-7" title="nach oben" onClick={() => move(idx, -1)}>↑</Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" title="nach unten" onClick={() => move(idx, 1)}>↓</Button>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="entfernen"
                  onClick={() => set({ items: invoice.items.filter((i) => i.id !== it.id) })}>✕</Button>
              </div>
            );
            if (it.kind === "text") {
              return (
                <div key={it.id} className="ml-10 rounded-md border border-dashed bg-muted/30 p-2">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Erläuterungstext</span>
                    <div className="ml-auto">{actions}</div>
                  </div>
                  <AutoTextarea value={it.title} placeholder="Erläuterung zur Position (Zeilenumbrüche werden übernommen) …"
                    onChange={(e) => setItem(it.id, { title: e.target.value })} />
                </div>
              );
            }
            pos += 1;
            const total = positionTotal(it);
            const opt = optionalTotal(it);
            return (
              <div key={it.id} className={cn("rounded-md border p-2", it.optional && "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/10")}>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-8 pb-2 text-center text-sm font-semibold tabular-nums">{pos}</div>
                  <div className="w-24">
                    <Label className="text-xs">Menge</Label>
                    <Input type="number" step="0.25" value={it.quantity} onChange={(e) => setItem(it.id, { quantity: Number(e.target.value) || 0 })} />
                  </div>
                  <div className="w-24">
                    <Label className="text-xs">Einheit</Label>
                    <Input value={it.unit} list="inv-units" onChange={(e) => setItem(it.id, { unit: e.target.value })} />
                  </div>
                  <div className="w-32">
                    <Label className="text-xs">Einzelpreis €</Label>
                    <Input type="number" step="0.01" value={it.unitPrice} onChange={(e) => setItem(it.id, { unitPrice: Number(e.target.value) || 0 })} />
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-xs">
                    <Checkbox aria-label={`Position ${pos} als Eventualposition`} checked={it.optional === true}
                      onCheckedChange={(checked) => setItem(it.id, { optional: checked === true })} />
                    Eventualposition
                  </label>
                  <div className="ml-auto pb-2 text-right text-sm font-medium tabular-nums">
                    {total !== null ? eur(total) : opt !== null ? <span className="text-muted-foreground">({eur(opt)})</span> : ""}
                  </div>
                  <div className="pb-1">{actions}</div>
                </div>
                <div className="mt-2 pl-10">
                  <AutoTextarea value={it.title} placeholder="Bezeichnung der Leistung …" onChange={(e) => setItem(it.id, { title: e.target.value })} />
                </div>
              </div>
            );
          })}
        </div>
        <datalist id="inv-units"><option value="St." /><option value="h" /><option value="m²" /><option value="pauschal" /><option value="psch." /></datalist>
      </div>

      <div className="grid gap-4 rounded-md border bg-card p-4 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">Nachlass auf Netto</h2>
          <div className="flex gap-2">
            {([["none", "Kein"], ["percent", "Prozentual %"], ["absolute", "Absolut €"]] as const).map(([v, l]) => (
              <Button key={v} size="sm" variant={invoice.discountType === v ? "default" : "outline"} onClick={() => set({ discountType: v })}>{l}</Button>
            ))}
          </div>
          {invoice.discountType !== "none" ? (
            <div className="grid grid-cols-[120px_1fr] gap-3">
              <div>
                <Label>{invoice.discountType === "percent" ? "Prozent" : "Betrag €"}</Label>
                <Input type="number" step="0.01" value={invoice.discountValue} onChange={(e) => set({ discountValue: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <Label>Bezeichnung</Label>
                <Input value={invoice.discountLabel} onChange={(e) => set({ discountLabel: e.target.value })} />
              </div>
            </div>
          ) : null}
          <div className="w-32">
            <Label>MwSt. %</Label>
            <Input type="number" value={invoice.vatRate} onChange={(e) => set({ vatRate: Number(e.target.value) || 0 })} />
          </div>
        </div>
        <div className="space-y-1 self-end text-sm tabular-nums">
          <Row l="Zwischensumme" v={eur(t.subtotal)} />
          {t.discount > 0 ? <Row l="Nachlass" v={`− ${eur(t.discount)}`} /> : null}
          <Row l="Nettosumme" v={eur(t.net)} />
          <Row l={`${invoice.vatRate}% MwSt.`} v={eur(t.vat)} />
          <div className="border-t pt-1 font-semibold"><Row l="Gesamtbetrag" v={eur(t.total)} /></div>
        </div>
      </div>

      <div className="rounded-md border bg-card p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Anmerkungen, Hinweise &amp; AGB</h2>
          <label className="ml-2 flex items-center gap-2 text-xs">
            <Checkbox checked={invoice.notesOnNewPage !== false} onCheckedChange={(c) => set({ notesOnNewPage: c === true })} />
            auf neuer Seite
          </label>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline"
              onClick={() => {
                if (invoice.notes?.trim() && !confirm("Vorhandene Anmerkungen durch den Standardtext ersetzen?")) return;
                set({ notes: DEFAULT_OFFER_NOTES });
              }}>Standardtext einsetzen</Button>
            {invoice.notes?.trim() ? (
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => set({ notes: "" })}>Leeren</Button>
            ) : null}
          </div>
        </div>
        <p className="mb-2 text-xs text-muted-foreground">
          Absätze mit Leerzeile trennen. „# Titel“ wird Überschrift, Zeilen wie „1. …“ oder „§ 1 …“ werden fett.
        </p>
        <AutoTextarea className="min-h-[120px] font-mono text-xs" value={invoice.notes ?? ""} placeholder="Keine Anmerkungen."
          onChange={(e) => set({ notes: e.target.value })} />
      </div>
    </>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between"><span>{l}</span><span>{v}</span></div>;
}

/** Vorschau-Spalte mit Zoomstufen. */
export function PreviewAside({ children }: { children: ReactNode }) {
  const [zoom, setZoom] = useState<"s" | "m" | "l">("m");
  useEffect(() => {
    try {
      const z = localStorage.getItem("inv-preview-zoom");
      if (z === "s" || z === "m" || z === "l") setZoom(z);
    } catch {
      /* ohne Speicher: Standard */
    }
  }, []);
  const conf = { s: { w: 480, scale: 0.53 }, m: { w: 620, scale: 0.7 }, l: { w: 820, scale: 0.94 } }[zoom];
  return (
    <aside className="print-area sticky top-16 h-[calc(100vh-5rem)] shrink-0 overflow-auto rounded-md border bg-muted/40 p-3" style={{ width: conf.w }}>
      <div className="no-print mb-2 flex justify-end gap-1">
        {(["s", "m", "l"] as const).map((z) => (
          <Button key={z} size="sm" variant={zoom === z ? "default" : "ghost"} className="h-6 px-2 text-xs"
            onClick={() => { setZoom(z); try { localStorage.setItem("inv-preview-zoom", z); } catch { /* egal */ } }}>
            {z === "s" ? "Klein" : z === "m" ? "Mittel" : "Groß"}
          </Button>
        ))}
      </div>
      <div className="doc-scale" style={{ transform: `scale(${conf.scale})` }}>{children}</div>
    </aside>
  );
}
