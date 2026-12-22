/** Daten einer Raumkarte im PDF-Layout „Raumkarte“ (Entwurf 04.12.2026):
 *  Tabelle Netto-Grundfläche (Teilflächen 1, 2 …), Tabelle Abzüge (A, B, C mit Teilen C₁, C₂),
 *  Ergebnisband und Flächenkasten. Funktioniert mit und ohne Geometrie aus Novikov CAD:
 *  ohne CAD wird jede Abzugszeile ein eigener Buchstabe, die Art folgt aus der Bezeichnung. */

import { emptyDeductionLines, negligibleParts, roomBreakdown, roomFactor, roundCommercial } from "./area";
import { effectiveDeductionFactor, kindFromName } from "./deduction-kind";
import { toCalcLines } from "./format";
import { outdoorKindOf, outdoorNote, type OutdoorKind } from "./outdoor";
import type { AreaKind, CadDeductionKind, CadRoomGeometry, RoomItem } from "./types";

export { kindFromName };

export interface CardPart {
  key: string;
  name: string;
  calc: string;
  area: number;
  factor: string;
  value: number;
}

export interface CardDeductionPiece {
  label: string;
  sub: string;
  calc: string;
  area: number;
  /** nur gesetzt, wenn die Teile unterschiedliche Faktoren haben */
  factor?: string;
}

export interface CardDeduction {
  letter: string;
  kind: CadDeductionKind;
  name: string;
  calc: string;
  area: number;
  factor: string;
  deducted: number;
  /** Grundfläche ≤ 0,10 m², nicht abgezogen (§ 3 Abs. 3 Nr. 1 WoFlV) */
  overmeasured: boolean;
  pieces: CardDeductionPiece[];
}

export interface RoomCard {
  parts: CardPart[];
  deductions: CardDeduction[];
  net: number;
  deductionSum: number;
  result: number;
  areaKind: AreaKind;
  /** Außenfläche: Grundfläche × Raumfaktor, ohne Abzüge */
  terraceFactor?: string;
  /** Flächenart der Außenfläche (Terrasse, Loggia …) */
  outdoorKind?: OutdoorKind;
  /** Vermerk bei mehr als 25 % („Abweichende Anrechnung nach § 4 Nr. 4 WoFlV …“) */
  outdoorNote?: string;
}

/** CAD-Geometrie ohne leere Abzugsteile (ein Maß 0). Gefiltert wird vor der Nummerierung:
 *  Kennbuchstaben A, B, C … und Indizes ₁, ₂ … laufen danach lückenlos. */
export function visibleCad(room: Pick<RoomItem, "cad" | "calculationLines" | "measureDigits">): CadRoomGeometry | undefined {
  if (!room.cad) return undefined;
  const empty = emptyDeductionLines(room);
  const deductions = room.cad.deductions
    .map((d) => ({ ...d, pieces: d.pieces.filter((p) => !empty.has(p.line)) }))
    .filter((d) => d.pieces.length > 0)
    .map((d, i) => ({
      ...d,
      letter: letterFor(i),
      pieces: [...d.pieces].sort((a, b) => a.index - b.index).map((p, j) => ({ ...p, index: j + 1 })),
    }));
  return { ...room.cad, deductions };
}

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const subscript = (n: number) => String(n).replace(/\d/g, (d) => SUB[Number(d)]!);

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export function letterFor(index: number): string {
  if (index < 26) return LETTERS[index]!;
  return LETTERS[Math.floor(index / 26) - 1]! + LETTERS[index % 26]!;
}

/** § 3 Abs. 3 Nr. 1 WoFlV: Schornsteine, Pfeiler, Säulen, Vormauerungen und Bekleidungen werden nur
 *  abgezogen, wenn ihre Grundfläche mehr als 0,1 m² beträgt; kleinere werden übermessen (Faktor 0 %). */
export const OVERMEASURE_MAX_AREA = 0.1;
export function isOvermeasured(kind: CadDeductionKind, area: number): boolean {
  return (kind === "chimney" || kind === "lining") && area > 0 && area <= OVERMEASURE_MAX_AREA + 1e-9;
}
export const OVERMEASURED_LABEL = "übermessen";

/** Bezeichnung im Exportdokument: Höhenbereiche immer als lichte Raumhöhe,
 *  Vormauerungen mit dem Zusatz Vorbauwand. Eigene Bezeichnungen mit diesen Angaben bleiben. */
export function exportDeductionName(name: string, kind: CadDeductionKind = kindFromName(name)): string {
  if (kind === "height_1_2" && !/licht/i.test(name)) return "Lichte Raumhöhe 1\u2060–\u20602\u00a0m";
  if (kind === "height_below_1" && !/licht/i.test(name)) return "Lichte Raumhöhe unter\u00a01\u00a0m";
  if (kind === "lining" && /^vormauerung$/i.test(name.trim())) return "Vormauerung / Vorbauwand";
  return name;
}

const pctText = (f: string | undefined) => (f ?? "100 %").trim();
const pctValue = (f: string | undefined) => {
  const v = Number.parseFloat(pctText(f).replace(",", "."));
  return Number.isFinite(v) ? v / 100 : 1;
};

export function buildRoomCard(room: RoomItem): RoomCard {
  const breakdown = roomBreakdown(room);
  const values = new Map(breakdown.lines.map((l) => [l.sourceIndex, l]));
  const lines = toCalcLines(room.calculationLines, room.measureDigits, negligibleParts(room));
  const triangleLines = new Set(
    (room.cad?.parts ?? []).filter((p) => p.shape === "triangle").map((p) => p.line),
  );

  const parts: CardPart[] = lines
    .filter((l) => !l.deduction && !l.section)
    .map((l, i) => {
      const v = values.get(l.sourceIndex);
      const area = v ? Math.abs(v.value) : 0;
      const triangle = room.cad ? triangleLines.has(l.sourceIndex) : /\/\s*2\s*$/.test(l.body);
      const factor = room.terrace ? "100 %" : pctText(roomFactor(room));
      return {
        key: String(i + 1),
        name: v && v.value < 0 ? "abzüglich" : triangle ? "Dreieck" : "Teilfläche",
        calc: l.body,
        area,
        factor,
        value: v ? v.value * v.factor : 0,
      };
    });

  const empty = emptyDeductionLines(room);
  const dedLines = room.terrace ? [] : lines.filter((l) => l.deduction && !l.section && !empty.has(l.sourceIndex));
  const deductions: CardDeduction[] = [];
  const nameOf = (line: number) => room.deductionNames?.[line];
  const cad = visibleCad(room);
  if (room.cad && room.cad.deductions.length > 0 && !room.terrace) {
    (cad?.deductions ?? []).forEach((ded) => {
      const pieceLines = ded.pieces.map((p) => p.line);
      const pieceInfo = pieceLines.map((line) => ({
        line,
        calc: lines.find((l) => l.sourceIndex === line)?.body ?? "",
        value: values.get(line)?.value ?? 0,
        factor: pctText(effectiveDeductionFactor(room, line)),
      }));
      const same = pieceInfo.every((p) => p.factor === pieceInfo[0]?.factor);
      const area = pieceInfo.reduce((s, p) => s + p.value, 0);
      const deducted = pieceInfo.reduce((s, p) => s + p.value * pctValue(p.factor), 0);
      const multi = pieceInfo.length > 1;
      const overmeasured = isOvermeasured(ded.kind, area) && deducted === 0;
      deductions.push({
        letter: ded.letter,
        kind: ded.kind,
        name: exportDeductionName(nameOf(pieceLines[0] ?? -1) || ded.label, ded.kind),
        calc: multi
          ? pieceInfo.map((_, i) => `${ded.letter}${subscript(i + 1)}`).join(" + ")
          : (pieceInfo[0]?.calc ?? ""),
        area,
        factor: overmeasured ? OVERMEASURED_LABEL : same ? (pieceInfo[0]?.factor ?? "100 %") : "",
        deducted,
        overmeasured,
        pieces: multi
          ? pieceInfo.map((p, i) => ({
              label: ded.letter,
              sub: String(i + 1),
              calc: p.calc,
              area: p.value,
              ...(same ? {} : { factor: p.factor }),
            }))
          : [],
      });
    });
  } else {
    dedLines.forEach((l, i) => {
      const v = values.get(l.sourceIndex);
      const name = nameOf(l.sourceIndex);
      const factor = pctText(effectiveDeductionFactor(room, l.sourceIndex));
      const kind = kindFromName(name);
      const deducted = (v?.value ?? 0) * pctValue(factor);
      const overmeasured = isOvermeasured(kind, v?.value ?? 0) && deducted === 0;
      deductions.push({
        letter: letterFor(i),
        kind,
        name: exportDeductionName(name || "Abzug"),
        calc: l.body,
        area: v?.value ?? 0,
        factor: overmeasured ? OVERMEASURED_LABEL : factor,
        deducted,
        overmeasured,
        pieces: [],
      });
    });
  }

  // Netto-Grundfläche = Σ Teilfläche × Anrechnung (bei Terrassen vor dem Raumfaktor)
  const net = parts.length > 0 ? parts.reduce((s, p) => s + p.value, 0) : room.rawArea;
  return {
    parts,
    deductions,
    net: roundCommercial(net),
    deductionSum: roundCommercial(breakdown.deductions),
    result: breakdown.area,
    areaKind: room.areaKind,
    ...(room.terrace
      ? {
          terraceFactor: pctText(room.factor),
          outdoorKind: outdoorKindOf(room),
          ...(outdoorNote(room.factor, room.outdoorFactorReason)
            ? { outdoorNote: outdoorNote(room.factor, room.outdoorFactorReason)! }
            : {}),
        }
      : {}),
  };
}

/** „4,385 m x 3,40 m“ → Stücke mit hochgestellter dritter Stelle und „ד als Malzeichen. */
export function calcSegments(text: string): { text: string; sup?: string }[] {
  const out: { text: string; sup?: string }[] = [];
  const clean = text.replace(/\s[xX*]\s/g, " × ");
  const re = /(\d+,\d{2})(\d)(?!\d)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) {
    out.push({ text: clean.slice(last, m.index) + m[1], sup: m[2] ?? "" });
    last = m.index + m[0].length;
  }
  out.push({ text: clean.slice(last) });
  return out.filter((s) => s.text || s.sup);
}

export const RESULT_LABEL: Record<AreaKind, string> = {
  living: "Wohnfläche nach WoFlV",
  usable: "Nutzfläche",
  none: "Fläche ohne Anrechnung",
};

export const KIND_LABEL: Record<AreaKind, string> = {
  living: "WOHNFLÄCHE",
  usable: "NUTZFLÄCHE",
  none: "OHNE ANRECHNUNG",
};
