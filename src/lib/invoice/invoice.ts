import { roundCommercial } from "../woflv/area";

export type ItemKind = "position" | "text";
export type DiscountType = "none" | "percent" | "absolute";

export interface InvoiceItem {
  id: string;
  kind: ItemKind;
  quantity: number;
  unit: string;
  title: string;
  unitPrice: number;
  optional?: boolean;
}

export interface Invoice {
  customerNumber: string;
  recipientName: string;
  recipientAddress: string;
  invoiceDate: string;
  items: InvoiceItem[];
  discountType: DiscountType;
  discountValue: number;
  discountLabel: string;
  vatRate: number;
  paymentDays: number;
  /** Zusatzzeile unter dem Betreff (z. B. Objekt und Leistung). */
  subjectLine?: string;
  /** Bezug auf das Angebot (nur Rechnung), z. B. „AN-26-0003 vom 01.12.2026“. */
  offerRef?: string;
  /** Anmerkungen, Hinweise, AGB-Kurzfassung (Absätze durch Leerzeile getrennt). */
  notes?: string;
  /** Anmerkungen beginnen auf einer neuen Seite. */
  notesOnNewPage?: boolean;
  /** Verknüpfter Auftrag (nur Angebot). */
  orderId?: string;
}

export const newItemId = () => Math.random().toString(36).slice(2, 10);

export function todayDe(): string {
  return new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function defaultCustomerNumber(invoiceNumber: string | null): string {
  if (!invoiceNumber) return "";
  return invoiceNumber.replace(/^RE/, "KN");
}

export function emptyInvoice(invoiceNumber: string | null): Invoice {
  return {
    customerNumber: defaultCustomerNumber(invoiceNumber),
    recipientName: "",
    recipientAddress: "",
    invoiceDate: todayDe(),
    items: [
      { id: newItemId(), kind: "position", quantity: 1, unit: "St.", title: "Paket – Wohnflächenberechnung", unitPrice: 0 },
    ],
    discountType: "none",
    discountValue: 0,
    discountLabel: "Pauschaler Netto Nachlass",
    vatRate: 19,
    paymentDays: 14,
  };
}

export function normalizeInvoice(raw: unknown, invoiceNumber: string | null): Invoice {
  const base = emptyInvoice(invoiceNumber);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const r = raw as Partial<Invoice>;
  if (!Array.isArray(r.items)) return base;
  return { ...base, ...r, items: r.items };
}

const round2 = (n: number) => roundCommercial(n, 2);

export function positionTotal(item: InvoiceItem): number | null {
  return item.kind === "position" && !item.optional ? round2(item.quantity * item.unitPrice) : null;
}

export function computeTotals(inv: Invoice) {
  const subtotal = round2(
    inv.items.reduce((s, i) => s + (positionTotal(i) ?? 0), 0),
  );
  let discount = 0;
  if (inv.discountType === "percent") discount = round2((subtotal * inv.discountValue) / 100);
  if (inv.discountType === "absolute") discount = round2(inv.discountValue);
  discount = Math.min(discount, subtotal);
  const net = round2(subtotal - discount);
  const vat = round2((net * inv.vatRate) / 100);
  return { subtotal, discount, net, vat, total: round2(net + vat) };
}

export function eur(n: number): string {
  if (!n) return "-   EUR";
  return `${n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;
}

export function num(n: number): string {
  return n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
}

/** Gewichteter Betrag einer Eventualposition (nur zur Information, nicht in der Summe). */
export function optionalTotal(item: InvoiceItem): number | null {
  return item.kind === "position" && item.optional ? round2(item.quantity * item.unitPrice) : null;
}

export interface NoteBlock {
  kind: "title" | "section";
  title: string;
  body: string;
}

/** Anmerkungen in Abschnitte zerlegen: „# Titel“ = Überschrift, „1. …“ oder „§ 1 …“ = fetter Abschnittstitel. */
export function toNoteBlocks(text: string | undefined): NoteBlock[] {
  return (text ?? "")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [first = "", ...rest] = block.split("\n");
      if (first.startsWith("# ")) return { kind: "title" as const, title: first.slice(2).trim(), body: rest.join("\n").trim() };
      if (/^(\d+\.|§\s*\d+)\s/.test(first.trim())) return { kind: "section" as const, title: first.trim(), body: rest.join("\n").trim() };
      return { kind: "section" as const, title: "", body: block };
    });
}

/** Positionen eines Angebots für die Rechnung übernehmen (Eventualpositionen und ihre Erläuterungen nur auf Wunsch). */
export function itemsFromOffer(offer: Invoice, includeOptional = false): InvoiceItem[] {
  const out: InvoiceItem[] = [];
  let skip = false;
  for (const item of offer.items) {
    if (item.kind === "position") skip = !!item.optional && !includeOptional;
    if (skip) continue;
    out.push({ ...item, id: newItemId(), optional: includeOptional ? item.optional === true : false });
  }
  return out;
}

export const DEFAULT_OFFER_NOTES = `# Anmerkungen und Hinweise zum Angebot

1. Leistungsumfang
Die Wohn- und Nutzflächenberechnung erfolgt nach der Wohnflächenverordnung (WoFlV). Leistungen, die nicht ausdrücklich in diesem Angebot aufgeführt sind (z. B. Berechnungen nach DIN 277, Grundrisszeichnungen, Bauantragsunterlagen oder eine baurechtliche Prüfung), sind nicht enthalten und werden bei Bedarf gesondert angeboten.

2. Mitwirkung des Auftraggebers
Am vereinbarten Termin müssen alle Räume einschließlich Keller, Dachboden und Nebenräumen zugänglich sein. Vorhandene Unterlagen (Grundrisse, Baugenehmigung, frühere Flächenberechnungen) stellt der Auftraggeber vorab zur Verfügung. Erfolgt die Berechnung nach Planunterlagen, gilt deren Richtigkeit und Aktualität als vom Auftraggeber bestätigt.

3. Termine
Ein vereinbarter Vor-Ort-Termin kann bis 24 Stunden vorher kostenfrei verschoben werden. Bei kurzfristiger Absage oder wenn das Objekt nicht zugänglich ist, kann der entstandene Aufwand (Anfahrt und Zeit) in Rechnung gestellt werden.

4. Zusatzleistungen und Eventualpositionen
Ergeben sich während der Bearbeitung zusätzliche Leistungen (z. B. weitere Geschosse, Nebengebäude, Änderungswünsche nach Fertigstellung), werden diese nach Absprache als zusätzliche Position abgerechnet. Eventualpositionen sind nicht im Gesamtbetrag enthalten und werden nur nach ausdrücklicher Beauftragung ausgeführt und berechnet.

5. Vergütung und Zahlung
Die Rechnung wird nach Übergabe der Ergebnisse gestellt und ist innerhalb von 14 Tagen ohne Abzug zahlbar. Die Ergebnisse werden als PDF übermittelt.

# Allgemeine Geschäftsbedingungen (Kurzfassung)

§ 1 Geltung und Vertragsschluss
Diese Bedingungen gelten für alle Leistungen von NOVIKOV | PLAN & MAß. Der Auftrag kommt mit der Bestätigung dieses Angebots in Textform (z. B. per E-Mail) zustande. Abweichende Bedingungen des Auftraggebers gelten nur, wenn sie ausdrücklich bestätigt wurden.

§ 2 Haftung
Die Haftung ist unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie bei Verletzung von Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit wird nur bei Verletzung wesentlicher Vertragspflichten gehaftet, begrenzt auf den vertragstypisch vorhersehbaren Schaden. Abweichungen im Rahmen üblicher Messtoleranzen stellen keinen Mangel dar.

§ 3 Nutzung der Ergebnisse
Die Berechnung ist für den vereinbarten Zweck des Auftraggebers bestimmt. Die Weitergabe an Dritte im Rahmen dieses Zwecks (z. B. Bank, Notar, Käufer, Mieter) ist gestattet.

§ 4 Widerrufsrecht für Verbraucher
Ist der Auftraggeber Verbraucher und wird der Vertrag außerhalb von Geschäftsräumen oder ausschließlich per Fernkommunikation geschlossen, besteht ein gesetzliches Widerrufsrecht. Die Widerrufsbelehrung wird gesondert übermittelt.

§ 5 Datenschutz
Personenbezogene Daten werden ausschließlich zur Durchführung und Abrechnung des Auftrags verarbeitet.

§ 6 Schlussbestimmungen
Es gilt deutsches Recht. Ist der Auftraggeber Kaufmann, ist Gerichtsstand Hamburg. Sollte eine Bestimmung unwirksam sein, bleibt die Wirksamkeit der übrigen Bestimmungen unberührt.`;
