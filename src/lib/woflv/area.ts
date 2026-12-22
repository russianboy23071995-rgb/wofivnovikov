/** Flächenermittlung nach eigener Rechnung:
 *  Jedes Maß wird kaufmännisch auf 2 Nachkommastellen gerundet, dann gerechnet.
 *  Raumfläche = Σ (Grundfläche × Faktor der Teilfläche) − Σ (Abzugsfläche × Abzugsfaktor), Ergebnis kaufmännisch auf 2 Stellen.
 *  Der Faktor der Teilfläche fehlt im Normalfall (= 100 %).
 *  Ausnahme Terrasse: Grundfläche × Raumfaktor, Abzüge entfallen.
 *  Sonst ist der Raum-Anrechnungsfaktor nur Information für den Kunden und wird nicht eingerechnet.
 *
 *  Rechenweg-Zeilen werden als echte Formel ausgewertet (Punkt vor Strich, Klammern),
 *  damit auch Trapeze wie „(2,5 + 3,1) / 2 × 4“ oder „a × b / 2 × c“ richtig gerechnet werden. */
import { effectiveDeductionFactor } from "./deduction-kind";
import type { RoomItem } from "./types";

const pct = (f: string | undefined) => {
  const n = Number.parseFloat((f ?? "100").replace(",", "."));
  return Number.isFinite(n) ? n / 100 : 1;
};

/** Kaufmännisch runden (ab ,5 aufrunden), robust gegen Gleitkomma-Fehler. */
export function roundCommercial(value: number, digits = 2): number {
  const f = 10 ** digits;
  const sign = value < 0 ? -1 : 1;
  // Gleitkomma-Rauschen (z. B. 1,005 → 1,00499999…) vor dem Runden glätten.
  const scaled = Number((Math.abs(value) * f).toPrecision(12));
  return (sign * Math.round(scaled + 1e-9)) / f;
}

/* ---------- Tokenizer für Rechenweg-Zeilen ---------- */

export type Token =
  | { type: "num"; value: number; text: string; start: number; end: number }
  | { type: "op"; value: "+" | "-" | "*" | "/"; text: string; start: number; end: number }
  | { type: "paren"; value: "(" | ")"; text: string; start: number; end: number };

/** Zahl aus deutscher oder englischer Schreibweise lesen (1.234,56 · 1234,56 · 4.39). */
export function parseNumber(text: string): number {
  let t = text;
  if (t.includes(",") && t.includes(".")) t = t.replace(/\./g, "").replace(",", ".");
  else if (t.includes(",")) t = t.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, "");
  return Number(t);
}

const NUMBER_RE = /\d+(?:[.,]\d+)*/y;

/** Zerlegt die Formel einer Zeile; Einheiten (m, m², cm …) und sonstiger Text werden übersprungen. */
export function tokenize(formula: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i]!;
    if (/\d/.test(ch)) {
      NUMBER_RE.lastIndex = i;
      const m = NUMBER_RE.exec(formula)!;
      // Hochzahl einer Einheit (m2, cm3) ist keine Maßzahl
      if (/\p{L}/u.test(formula[i - 1] ?? "")) {
        i += m[0].length;
        continue;
      }
      tokens.push({ type: "num", value: parseNumber(m[0]), text: m[0], start: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    const op =
      ch === "+" ? "+"
      : ch === "-" || ch === "−" || ch === "–" ? "-"
      : ch === "*" || ch === "×" || ch === "·" || ((ch === "x" || ch === "X") && !/\p{L}/u.test(formula[i + 1] ?? "") && !/\p{L}/u.test(formula[i - 1] ?? "")) ? "*"
      : ch === "/" || ch === "÷" || ch === ":" ? "/"
      : null;
    if (op) {
      tokens.push({ type: "op", value: op, text: ch, start: i, end: i + 1 });
    } else if (ch === "(" || ch === "[") {
      tokens.push({ type: "paren", value: "(", text: ch, start: i, end: i + 1 });
    } else if (ch === ")" || ch === "]") {
      tokens.push({ type: "paren", value: ")", text: ch, start: i, end: i + 1 });
    }
    i += 1;
  }
  return tokens;
}

/** Genauigkeit der Maße: 2 = Zentimeter (Excel), 3 = halbe Zentimeter (Novikov CAD, 4,38⁵),
 *  "mm" = Millimeter (nur zum Vergleich mit dem Rechenergebnis der CAD). */
export type MeasurePrecision = number | "mm";

/** Maß kaufmännisch runden; bei 3 Stellen auf halbe Zentimeter (0,005 m): 3,469 → 3,470, 3,467 → 3,465. */
export function roundMeasure(value: number, digits: MeasurePrecision = 2): number {
  if (digits === "mm") return roundCommercial(value, 3);
  if (digits === 3) return roundCommercial(roundCommercial(value * 200, 6), 0) / 200;
  return roundCommercial(value, digits);
}

/** Wertet Tokens aus; jede Zahl wird vorher kaufmännisch gerundet (roundMeasure, Standard 2 Stellen). */
function evaluate(tokens: Token[], digits: MeasurePrecision = 2): number | null {
  let pos = 0;
  const peek = () => tokens[pos];
  function primary(): number | null {
    const t = peek();
    if (!t) return null;
    if (t.type === "op" && (t.value === "-" || t.value === "+")) {
      pos += 1;
      const v = primary();
      return v === null ? null : t.value === "-" ? -v : v;
    }
    if (t.type === "num") {
      pos += 1;
      return roundMeasure(t.value, digits);
    }
    if (t.type === "paren" && t.value === "(") {
      pos += 1;
      const v = sum();
      if (peek()?.type === "paren" && peek()!.value === ")") pos += 1;
      return v;
    }
    return null;
  }
  function product(): number | null {
    let v = primary();
    if (v === null) return null;
    for (;;) {
      const t = peek();
      if (t?.type === "op" && (t.value === "*" || t.value === "/")) {
        pos += 1;
        const r = primary();
        if (r === null) return null;
        if (t.value === "/") {
          if (r === 0) return null;
          v /= r;
        } else v *= r;
      } else if (t?.type === "num" || (t?.type === "paren" && t.value === "(")) {
        // „4,39 m 3,40 m“ ohne Operator: als Multiplikation lesen
        const r = primary();
        if (r === null) return null;
        v *= r;
      } else return v;
    }
  }
  function sum(): number | null {
    let v = product();
    if (v === null) return null;
    for (;;) {
      const t = peek();
      if (t?.type === "op" && (t.value === "+" || t.value === "-")) {
        pos += 1;
        const r = product();
        if (r === null) return null;
        v = t.value === "+" ? v + r : v - r;
      } else return v;
    }
  }
  const result = sum();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

/** Zerlegt eine gespeicherte Zeile in Vorzeichen-Markierung („+ “/„- “) und Formel ohne Archicad-Ergebnis. */
export function splitLine(raw: string): { marker: "" | "+" | "-"; formula: string } {
  let line = raw.trim();
  let marker: "" | "+" | "-" = "";
  const m = line.match(/^([-+−])\s+/);
  if (m) {
    marker = m[1] === "+" ? "+" : "-";
    line = line.slice(m[0].length);
  }
  line = line.replace(/^\d+\s*:\s*/, "");
  if (line.includes("=")) line = line.slice(0, line.indexOf("=")).trim();
  return { marker, formula: line };
}

/** Wert einer Rechenweg-Zeile (ohne Vorzeichen-Markierung), Archicad-Ergebnis nach "=" wird ignoriert. */
export function lineValue(raw: string, digits: MeasurePrecision = 2): number | null {
  const { formula } = splitLine(raw);
  const tokens = tokenize(formula);
  if (!tokens.some((t) => t.type === "num")) return null;
  return evaluate(tokens, digits);
}

/** Teilflächen unter 0,01 m² sind Mess- oder Zeichenungenauigkeiten: Sie zählen nicht und werden nicht aufgeführt. */
export const MIN_PART_AREA = 0.01;

/** Indizes der Grundflächenzeilen (calculationLines) unter MIN_PART_AREA. */
export function negligibleParts(room: { calculationLines: string[]; measureDigits?: 2 | 3 | undefined }): Set<number> {
  const skip = new Set<number>();
  let inDed = false;
  room.calculationLines.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    if (t.startsWith("Abzüge")) {
      inDed = true;
      return;
    }
    if (inDed) return;
    const v = lineValue(t, room.measureDigits ?? 2);
    if (v !== null && Math.abs(v) < MIN_PART_AREA) skip.add(i);
  });
  return skip;
}

/** Abzugszeilen ohne Fläche, weil mindestens ein Maß 0 ist („0,00 m × 0,00 m / 2“).
 *  Sie werden in Tabelle, Summenformel und Skizze ausgelassen. Kleine echte Flächen
 *  (Ergebnis gerundet 0,00 m², aber nicht 0) bleiben erhalten. */
export function emptyDeductionLines(room: { calculationLines: string[]; measureDigits?: 2 | 3 | undefined }): Set<number> {
  const empty = new Set<number>();
  let inDed = false;
  room.calculationLines.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    if (t.startsWith("Abzüge")) {
      inDed = true;
      return;
    }
    if (inDed && lineValue(t, room.measureDigits ?? 2) === 0) empty.add(i);
  });
  return empty;
}

export interface LineBreakdown {
  sourceIndex: number;
  deduction: boolean;
  /** Ungewichteter Wert der Zeile (m²). */
  value: number;
  /** Anrechnungsfaktor der Abzugszeile (0–1). */
  factor: number;
}

export interface AreaBreakdown {
  base: number;
  deductions: number;
  area: number;
  lines: LineBreakdown[];
}

export function roomBreakdown(
  room: Pick<RoomItem, "calculationLines" | "rawArea" | "deductionFactors"> & {
    deductionNames?: RoomItem["deductionNames"];
    cad?: RoomItem["cad"];
    factor?: string;
    factorChanged?: boolean;
    terrace?: boolean;
    measureDigits?: 2 | 3 | "mm";
  },
): AreaBreakdown {
  let base = 0;
  let deductions = 0;
  let inDed = false;
  let baseParsed = false;
  const lines: LineBreakdown[] = [];
  room.calculationLines.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    if (t.startsWith("Abzüge")) {
      inDed = true;
      return;
    }
    let v = lineValue(t, room.measureDigits ?? 2);
    if (v === null) return;
    if (!inDed && Math.abs(v) < MIN_PART_AREA) {
      baseParsed = true; // erkannt, aber nicht nennenswert
      return;
    }
    if (!inDed && splitLine(t).marker === "-") v = -v;
    // Grundflächenzeilen: Raumfaktor (nur mit Haken „Ändern“); Terrassen erst nach der Summe
    const factor = inDed
      ? pct(effectiveDeductionFactor(room, i))
      : room.terrace
        ? 1
        : pct(roomFactor({ factor: room.factor ?? "100 %", factorChanged: room.factorChanged }));
    lines.push({ sourceIndex: i, deduction: inDed, value: v, factor });
    if (inDed) {
      if (!room.terrace) deductions += v * factor;
    } else {
      baseParsed = true;
      base += v * factor;
    }
  });
  if (!baseParsed) {
    base = room.rawArea;
    if (!room.terrace) base *= pct(roomFactor({ factor: room.factor ?? "100 %", factorChanged: room.factorChanged }));
  }
  if (room.terrace) base *= pct(room.factor);
  const area = roundCommercial(base - deductions);
  return { base, deductions, area: Math.max(0, area), lines };
}

export const roomArea = (room: Parameters<typeof roomBreakdown>[0]) => roomBreakdown(room).area;

/** Summe bereits gerundeter Raumflächen (Gleitkomma-sicher). */
export function sumAreas(values: number[]): number {
  return roundCommercial(values.reduce((s, v) => s + v, 0));
}

/** Wirksamer Raumfaktor: bei Terrassen und mit Haken „Ändern“ der gewählte, sonst 100 %. */
export function roomFactor(room: {
  factor: string;
  terrace?: boolean | undefined;
  factorChanged?: boolean | undefined;
}): string {
  return room.terrace || room.factorChanged ? room.factor : "100 %";
}
