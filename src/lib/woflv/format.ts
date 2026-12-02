/** Deutsche Zahlenformatierung und Aufbereitung der Rechenwege. */
import { BASE_AREA_TITLE, DEDUCTION_SECTION_TITLE } from "./defaults";
import { roundCommercial } from "./area";

export function formatArea(value: number): string {
  return `${roundCommercial(value).toFixed(2).replace(".", ",")} m²`;
}

export function formatNumber(value: number): string {
  return roundCommercial(value).toFixed(2).replace(".", ",");
}

/** Zeigt jede Zahl im Rechenweg mit genau zwei Nachkommastellen an. */
export function roundCalculationText(text: string): string {
  return text.replace(/(?<![\p{L}\d])\d+(?:,\d+)?(?![\p{L}\d])/gu, (match) => {
    const value = Number(match.replace(",", "."));
    return roundCommercial(value).toFixed(2).replace(".", ",");
  });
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
export function toCalcLines(lines: string[]): CalcLine[] {
  const result: CalcLine[] = [];
  let lineInSection = 0;
  let inDeductions = false;

  if (lines.some((raw) => raw.trim() !== "")) {
    result.push({ prefix: "", body: BASE_AREA_TITLE, section: true, base: true, sourceIndex: -1 });
  }

  lines.forEach((raw, sourceIndex) => {
    const line = roundCalculationText(raw.trim());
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
      result.push({ prefix: "+", body: line.slice(2).trim(), sourceIndex, deduction });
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
