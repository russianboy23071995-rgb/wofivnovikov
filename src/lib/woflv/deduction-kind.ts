/** Art einer Abzugszeile und der daraus folgende wirksame Abzugsfaktor (ohne Rechenkern, damit area.ts es nutzen kann). */
import type { CadDeductionKind, CadRoomGeometry, RoomItem } from "./types";

/** Abzugsart aus der Bezeichnung (Excel-Räume ohne CAD-Geometrie). */
export function kindFromName(name: string | undefined): CadDeductionKind {
  const n = (name ?? "").toLowerCase();
  if (/schornstein|kamin|pfeiler|stütze|säule/.test(n)) return "chimney";
  if (/(kleiner|unter)\s*1\s*m/.test(n)) return "height_below_1";
  if (/1\s*[-–]\s*2\s*m/.test(n)) return "height_1_2";
  if (/vormauer|verkleid|vorwand/.test(n)) return "lining";
  if (/nische/.test(n)) return "niche";
  if (/treppe/.test(n)) return "stair";
  return "other";
}

type KindSource = {
  deductionNames?: Record<number, string> | undefined;
  cad?: Pick<CadRoomGeometry, "deductions"> | undefined;
};

/** Art der Abzugszeile `line` (Index in calculationLines): aus der CAD, sonst aus der Bezeichnung. */
export function deductionKindOf(room: KindSource, line: number): CadDeductionKind {
  const ded = room.cad?.deductions.find((d) => d.pieces.some((p) => p.line === line));
  return ded ? ded.kind : kindFromName(room.deductionNames?.[line]);
}

/** Flächen unter 1 m lichter Höhe zählen nach § 4 WoFlV nicht: Sie werden immer zu 100 % abgezogen,
 *  auch wenn in der Zeile ein anderer Faktor steht (z. B. 0 % aus der CAD oder von Hand). */
export const FIXED_DEDUCTION_FACTOR: Partial<Record<CadDeductionKind, string>> = {
  height_below_1: "100 %",
};

/** Wirksamer Abzugsfaktor einer Zeile als Text („50 %“); ohne Angabe 100 %. */
export function effectiveDeductionFactor(
  room: KindSource & Pick<RoomItem, "deductionFactors">,
  line: number,
): string {
  return (
    FIXED_DEDUCTION_FACTOR[deductionKindOf(room, line)] ?? room.deductionFactors?.[line] ?? "100 %"
  );
}
