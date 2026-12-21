/** Fahrtenbuch: Abgleich Straße → Auftrag, Kilometer, Summen und CSV-Export (ohne Datenbank, testbar). */

export interface Trip {
  id: string;
  trip_date: string; // YYYY-MM-DD
  start_address: string;
  destination: string;
  purpose: string;
  auftrag_id: string | null;
  km: number;
  odometer_start: number | null;
  odometer_end: number | null;
  note: string;
}

export interface OrderRef {
  id: string;
  address: string;
  object_name: string;
  status: string;
  invoice_number: string | null;
  closed_at: string | null;
  updated_at: string;
}

export interface OrderMatch {
  order: OrderRef;
  /** Wie oft der Auftrag schon im Fahrtenbuch steht. */
  tripCount: number;
}

/** Vereinheitlicht Adressen: Groß/klein, ß, „Straße/Str.“, Satzzeichen und Leerzeichen. */
export function normalizeAddress(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/strasse\b|str\b\.?/g, "str")
    .replace(/[.,;:/()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Aufträge, deren Objektadresse die eingegebene Straße enthält.
 * Abgeschlossene zuerst (neueste oben), offene danach. Ab 3 Zeichen.
 */
export function matchOrders(
  query: string,
  orders: OrderRef[],
  trips: Pick<Trip, "auftrag_id">[] = [],
  limit = 6,
): OrderMatch[] {
  const q = normalizeAddress(query);
  if (q.length < 3) return [];
  const words = q.split(" ");
  const counts = new Map<string, number>();
  for (const t of trips)
    if (t.auftrag_id) counts.set(t.auftrag_id, (counts.get(t.auftrag_id) ?? 0) + 1);
  const time = (o: OrderRef) => Date.parse(o.closed_at ?? o.updated_at) || 0;
  return orders
    .filter((o) => {
      const a = normalizeAddress(`${o.address} ${o.object_name}`);
      return a && words.every((w) => a.includes(w));
    })
    .sort(
      (a, b) => Number(b.status === "closed") - Number(a.status === "closed") || time(b) - time(a),
    )
    .slice(0, limit)
    .map((order) => ({ order, tripCount: counts.get(order.id) ?? 0 }));
}

/** Vorschlag für den Zweck der Fahrt aus dem Auftrag. */
export function purposeFor(o: OrderRef): string {
  const name = o.object_name?.trim() || o.address.trim();
  return o.invoice_number ? `Auftrag ${o.invoice_number}: ${name}` : `Auftrag: ${name}`;
}

/** Kilometer aus Kilometerstand, sonst null. */
export function kmFromOdometer(start: number | null, end: number | null): number | null {
  if (
    start === null ||
    end === null ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end < start
  )
    return null;
  return end - start;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function tripsOfYear(trips: Trip[], year: number): Trip[] {
  return trips
    .filter((t) => t.trip_date.startsWith(`${year}-`))
    .sort((a, b) => a.trip_date.localeCompare(b.trip_date) || a.id.localeCompare(b.id));
}

export function yearsOf(trips: Trip[], current: number): number[] {
  const set = new Set<number>([current, current - 1]);
  for (const t of trips) set.add(Number(t.trip_date.slice(0, 4)));
  return [...set].filter(Number.isFinite).sort((a, b) => b - a);
}

/** Kilometer je Monat (Index 0 = Januar), Summe und Pauschale. Gerechnet in Zehntel-km, ohne Rundungsdrift. */
export function yearSummary(trips: Trip[], rate: number) {
  const tenths = Array.from({ length: 12 }, () => 0);
  for (const t of trips) {
    const m = Number(t.trip_date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) tenths[m] = (tenths[m] ?? 0) + Math.round(Number(t.km) * 10);
  }
  const months = tenths.map((x) => x / 10);
  const total = tenths.reduce((s, x) => s + x, 0) / 10;
  const amount = Math.round(total * rate * 100) / 100;
  return { months, total, count: trips.length, amount };
}

export const MONTHS = [
  "Jan",
  "Feb",
  "Mär",
  "Apr",
  "Mai",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Dez",
];

export const fmtKm = (n: number) =>
  `${n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;

export function fmtDateDe(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}.${m}.${y}` : iso;
}

function csvCell(v: string): string {
  return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV mit Semikolon und Dezimalkomma, öffnet in deutschem Excel direkt richtig. */
export function toCsv(trips: Trip[], orders: Map<string, OrderRef>): string {
  const head = [
    "Datum",
    "Start",
    "Ziel",
    "Zweck",
    "Auftrag",
    "km",
    "km-Stand Beginn",
    "km-Stand Ende",
    "Notiz",
  ];
  const num = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
  const lines = trips.map((t) => {
    const o = t.auftrag_id ? orders.get(t.auftrag_id) : undefined;
    return [
      fmtDateDe(t.trip_date),
      t.start_address,
      t.destination,
      t.purpose,
      o ? (o.invoice_number ?? o.address) : "",
      num(round1(Number(t.km))),
      num(t.odometer_start),
      num(t.odometer_end),
      t.note,
    ]
      .map(csvCell)
      .join(";");
  });
  return "\uFEFF" + [head.join(";"), ...lines].join("\r\n") + "\r\n";
}
