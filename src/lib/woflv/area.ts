/** Flächenermittlung nach eigener Rechnung:
 *  Jedes Maß wird kaufmännisch auf 2 Nachkommastellen gerundet, dann gerechnet.
 *  Raumfläche = Σ Grundflächen − Σ (Abzugsfläche × Abzugsfaktor).
 *  Ausnahme Terrasse: Grundfläche × Raumfaktor, Abzüge entfallen.
 *  Sonst ist der Raum-Anrechnungsfaktor nur Information für den Kunden und wird nicht eingerechnet. */
import type { RoomItem } from "./types";

const pct = (f: string | undefined) => {
  const n = Number.parseFloat((f ?? "100").replace(",", "."));
  return Number.isFinite(n) ? n / 100 : 1;
};

/** Kaufmännisch runden (ab ,5 aufrunden), robust gegen Gleitkomma-Fehler. */
export function roundCommercial(value: number, digits = 2): number {
  const f = 10 ** digits;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * f + 1e-7)) / f;
}

const toNum = (s: string) => Number(s.replace(",", "."));

/** Wert einer Rechenweg-Zeile aus den Maßen (a × b [× c] [/ n]), Archicad-Ergebnis nach "=" wird ignoriert. */
export function lineValue(raw: string): number | null {
  let line = raw.trim().replace(/^[-+]\s*/, "").replace(/^\d+\s*:\s*/, "");
  if (line.includes("=")) line = line.slice(0, line.indexOf("="));
  let divisor = 1;
  const div = line.match(/\/\s*(\d+(?:[.,]\d+)?)\s*$/);
  if (div) {
    divisor = toNum(div[1]!) || 1;
    line = line.slice(0, div.index);
  }
  const nums = line.match(/\d+(?:[.,]\d+)?/g);
  if (!nums) return null;
  return nums.map((n) => roundCommercial(toNum(n))).reduce((a, b) => a * b, 1) / divisor;
}

export interface AreaBreakdown { base: number; deductions: number; area: number; }

export function roomBreakdown(room: Pick<RoomItem, "calculationLines" | "rawArea" | "deductionFactors"> & { factor?: string; terrace?: boolean }): AreaBreakdown {
  let base = 0;
  let deductions = 0;
  let inDed = false;
  let parsed = false;
  room.calculationLines.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    if (t.startsWith("Abzüge")) { inDed = true; return; }
    if (inDed && room.terrace) return;
    const v = lineValue(t);
    if (v === null) return;
    parsed = true;
    if (inDed) deductions += v * pct(room.deductionFactors?.[i]);
    else base += v;
  });
  if (!parsed) base = room.rawArea;
  if (room.terrace) base *= pct(room.factor);
  const area = roundCommercial(base - deductions);
  return { base, deductions, area: Math.max(0, area) };
}

export const roomArea = (room: Parameters<typeof roomBreakdown>[0]) => roomBreakdown(room).area;
