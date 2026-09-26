/** Deutsche Zahlenformatierung und Aufbereitung der Rechenwege. */

export function formatArea(value: number): string {
  return `${value.toFixed(2).replace(".", ",")} m²`;
}

export function formatNumber(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

/** Zeigt jede Zahl im Rechenweg mit genau zwei Nachkommastellen an. */
export function roundCalculationText(text: string): string {
  return text.replace(/(?<![\p{L}\d])\d+(?:,\d+)?(?![\p{L}\d])/gu, (match) => {
    const value = Number(match.replace(",", "."));
    return value.toFixed(2).replace(".", ",");
  });
}

export interface CalcLine {
  prefix: string;
  body: string;
  section?: boolean;
}

/** Wandelt gespeicherte Rechenweg-Zeilen in Anzeigezeilen (wie in der PDF-Vorlage). */
export function toCalcLines(lines: string[]): CalcLine[] {
  const result: CalcLine[] = [];
  let lineInSection = 0;

  for (const raw of lines) {
    const line = roundCalculationText(raw.trim());
    if (!line) continue;

    if (line.startsWith("Abzüge")) {
      result.push({ prefix: "", body: line, section: true });
      lineInSection = 0;
      continue;
    }
    if (line.startsWith("- ")) {
      result.push({ prefix: "-", body: line.slice(2).trim() });
      lineInSection += 1;
      continue;
    }
    if (line.startsWith("+ ")) {
      result.push({ prefix: "+", body: line.slice(2).trim() });
      lineInSection += 1;
      continue;
    }
    result.push({ prefix: lineInSection === 0 ? "" : "+", body: line });
    lineInSection += 1;
  }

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
