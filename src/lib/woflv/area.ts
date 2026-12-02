/** Flächenermittlung: Grundfläche × Raumfaktor − Σ (Abzugsfläche × Abzugsfaktor). */
import type { RoomItem } from "./types";

const pct = (f: string | undefined) => {
  const n = Number.parseFloat((f ?? "100").replace(",", "."));
  return Number.isFinite(n) ? n / 100 : 1;
};

/** Wert einer Rechenweg-Zeile: Ergebnis nach "=", sonst Produkt der Maße. */
export function lineValue(raw: string): number | null {
  let line = raw.trim().replace(/^[-+]\s*/, "").replace(/^\d+\s*:\s*/, "");
  if (line.includes("=")) line = line.slice(line.lastIndexOf("=") + 1);
  const nums = line.match(/\d+(?:[.,]\d+)?/g);
  if (!nums) return null;
  return nums.map((n) => Number(n.replace(",", "."))).reduce((a, b) => a * b, 1);
}

export interface AreaBreakdown { base: number; deductions: number; area: number; }

export function roomBreakdown(room: Pick<RoomItem, "calculationLines" | "rawArea" | "factor" | "deductionFactors">): AreaBreakdown {
  let base = 0;
  let deductions = 0;
  let inDed = false;
  let parsed = false;
  room.calculationLines.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    if (t.startsWith("Abzüge")) { inDed = true; return; }
    const v = lineValue(t);
    if (v === null) return;
    parsed = true;
    if (inDed) deductions += v * pct(room.deductionFactors?.[i]);
    else base += v;
  });
  if (!parsed) base = room.rawArea;
  const area = Math.round((base * pct(room.factor) - deductions) * 100 + 1e-7) / 100;
  return { base, deductions, area: Math.max(0, area) };
}

export const roomArea = (room: Parameters<typeof roomBreakdown>[0]) => roomBreakdown(room).area;
