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

const round2 = (n: number) => Math.round(n * 100) / 100;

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
