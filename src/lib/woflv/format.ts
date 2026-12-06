/** Deutsche Zahlenformatierung und Aufbereitung der Rechenwege. */
import { BASE_AREA_TITLE, DEDUCTION_SECTION_TITLE } from "./defaults";
import { roundCommercial, roundMeasure, splitLine, tokenize } from "./area";

export function formatArea(value: number): string {
  return `${roundCommercial(value).toFixed(2).replace(".", ",")} m²`;
}

export function formatNumber(value: number): string {
  return roundCommercial(value).toFixed(2).replace(".", ",");
}

/** Maßzahl für den Rechenweg: zwei Nachkommastellen; bei `digits = 3` die dritte nur, wenn sie nicht 0 ist (4,385 · 3,40). */
export function formatMeasure(value: number, digits: 2 | 3 = 2): string {
  if (digits === 3) {
    // halbe Zentimeter: dritte Stelle ist immer 5 oder entfällt
    const v = roundMeasure(value, 3);
    if (Math.abs(v - roundCommercial(v, 2)) > 1e-9) return v.toFixed(3).replace(".", ",");
    return formatNumber(v);
  }
  return formatNumber(value);
}

/** Zeigt jede Maßzahl im Rechenweg mit genau zwei Nachkommastellen an (siehe formatMeasure).
 *  Ganzzahlige Teiler („/ 2“) bleiben ganzzahlig, ein Archicad-Ergebnis nach „=“ wird entfernt. */
export function roundCalculationText(text: string, digits: 2 | 3 = 2): string {
  const trimmed = text.trim();
  const { marker, formula } = splitLine(trimmed);
  const tokens = tokenize(formula);
  if (!tokens.some((t) => t.type === "num")) return trimmed;
  let out = "";
  let last = 0;
  tokens.forEach((t, i) => {
    if (t.type !== "num") return;
    const prev = tokens[i - 1];
    const isDivisor = prev?.type === "op" && prev.value === "/" && Number.isInteger(t.value);
    out += formula.slice(last, t.start) + (isDivisor ? String(t.value) : formatMeasure(t.value, digits));
    last = t.end;
  });
  out += formula.slice(last);
  return `${marker ? `${marker} ` : ""}${out.trim()}`;
}

export interface CalcLine {
  prefix: string;
  body: string;
  section?: boolean;
  /** Index der Ursprungszeile in calculationLines. */
  sourceIndex: number;
  /** Zeile gehört zum Abschnitt Abzüge/Dachschrägen. */
  deduction?: boolean;
  /** Titelzeile über den Grundflächen des Raums. */
  base?: boolean;
}

/** Wandelt gespeicherte Rechenweg-Zeilen in Anzeigezeilen (wie in der PDF-Vorlage). */
export function toCalcLines(
  lines: string[],
  digits: 2 | 3 = 2,
  /** ausgelassene Zeilen, z. B. Teilflächen unter 0,01 m² (negligibleParts) */
  skip?: Set<number>,
): CalcLine[] {
  const result: CalcLine[] = [];
  let lineInSection = 0;
  let inDeductions = false;

  if (lines.some((raw) => raw.trim() !== "")) {
    result.push({ prefix: "", body: BASE_AREA_TITLE, section: true, base: true, sourceIndex: -1 });
  }

  lines.forEach((raw, sourceIndex) => {
    if (skip?.has(sourceIndex)) return;
    const line = roundCalculationText(raw.trim(), digits);
    if (!line) return;

    if (line.startsWith("Abzüge")) {
      result.push({ prefix: "", body: DEDUCTION_SECTION_TITLE, section: true, sourceIndex });
      lineInSection = 0;
      inDeductions = true;
      return;
    }
    const deduction = inDeductions;
    if (line.startsWith("- ")) {
      result.push({ prefix: "-", body: line.slice(2).trim(), sourceIndex, deduction });
      lineInSection += 1;
      return;
    }
    if (line.startsWith("+ ")) {
      // nach ausgelassener erster Zeile beginnt der Abschnitt ohne „+“
      result.push({ prefix: lineInSection === 0 && skip?.size ? "" : "+", body: line.slice(2).trim(), sourceIndex, deduction });
      lineInSection += 1;
      return;
    }
    result.push({ prefix: lineInSection === 0 ? "" : "+", body: line, sourceIndex, deduction });
    lineInSection += 1;
  });

  return result;
}

/** Raumbezeichnung: Schrägstrich wird zum Zeilenumbruch. */
export function nameLines(text: string): string[] {
  if (!text) return [];
  if (text.includes("/")) {
    return text
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return text.split("\n");
}

export interface PrefaceBlock {
  title: string;
  body: string;
}

/** Vorbemerkungen: Absätze mit fetten Abschnittstiteln (1.–6.). */
export function toPrefaceBlocks(text: string): PrefaceBlock[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [first = "", ...rest] = block.split("\n");
      const title = first.trim();
      if (/^\d+\.\s/.test(title)) {
        return { title, body: rest.join("\n").trim() };
      }
      return { title: "", body: block };
    });
}

/** Anrechnungsfaktor einer Abzugszeile (Standard: 100 %). */
export function deductionFactorFor(
  factors: Record<number, string> | undefined,
  sourceIndex: number,
): string {
  return factors?.[sourceIndex] ?? "100 %";
}
