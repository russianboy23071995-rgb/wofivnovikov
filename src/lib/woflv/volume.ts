/** Umbauter Raum in Anlehnung an DIN 277 (1950), vereinfacht.
 *
 *  - Je Geschoss: Brutto-Grundfläche aus Außenmaßen (Rechtecke a × b) × Geschosshöhe.
 *    Geschosshöhe = lichte Raumhöhe + Decke inkl. Fußbodenaufbau (OK Fußboden bis OK Fußboden).
 *  - Dachraum über der Traufgrundfläche L × B: Satteldach oder Walmdach.
 *    Firsthöhe aus der Neigung der langen Dachflächen (B/2 × tan α) oder von Hand.
 *    Beim Walmdach ergibt sich die Tiefe der Walmflächen aus der Firstlänge: (L − First) / 2.
 *    Kniestock: L × B × Kniestockhöhe kommt zum Dachraum hinzu.
 *  - Nicht ausgebauter Dachraum zählt zu einem Drittel, ausgebauter voll.
 *
 *  Jede Zeile wird auf zwei Nachkommastellen gerundet, Summen aus den gerundeten Zeilen –
 *  so lässt sich jede Rechnung im PDF nachrechnen. */
import { roundCommercial } from "./area";
import type { VolumeCalc, VolumeRoof, VolumeStorey } from "./types";

const r2 = (v: number) => roundCommercial(v, 2);
const ok = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v > 0;

export const DEFAULT_SLAB = 0.3;
export const UNDEVELOPED_ROOF_SHARE = 1 / 3;

export interface StoreyResult {
  storey: VolumeStorey;
  parts: { id: string; name: string; a: number; b: number; area: number }[];
  area: number;
  height: number;
  volume: number;
}

export interface RoofResult {
  kind: VolumeRoof["kind"];
  /** Firsthöhe über Traufe */
  height: number;
  /** aus Neigung berechnet (false = von Hand) */
  heightFromPitch: boolean;
  /** Herleitung der Firsthöhe: von Hand, aus der Neigung der langen Seiten oder (Walmdach)
   *  aus Firstlänge und Neigung der Walmflächen */
  heightSource: "manual" | "long" | "hip";
  /** Neigung der langen Dachflächen: gemessen bzw. aus der Firsthöhe ergeben */
  longPitch: number | null;
  /** Abweichung gemessener Winkel zur Geometrie (kein Fehler, nur Hinweis) */
  warnings: string[];
  /** Walmdach: Grundrisstiefe einer Walmfläche */
  hipRun: number;
  /** Walmdach: Neigung der Walmflächen (Probe) */
  hipPitch: number | null;
  lines: { key: string; name: string; calc: string; value: number }[];
  /** Rauminhalt Dachraum gesamt */
  volume: number;
  share: number;
  /** anzurechnender Anteil */
  counted: number;
  problems: string[];
}

export interface VolumeResult {
  storeys: StoreyResult[];
  roof: RoofResult | null;
  total: number;
  problems: string[];
}

export function newVolumeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Vorgabe beim Einschalten: je benutztem Geschoss eine Zeile mit einem leeren Rechteck. */
export function defaultVolume(floorNames: string[]): VolumeCalc {
  return {
    enabled: true,
    storeys: (floorNames.length ? floorNames : ["Erdgeschoss"]).map((name) => ({
      id: newVolumeId("st"),
      name,
      clearHeight: name.toLowerCase().includes("keller") ? 2.2 : 2.5,
      slab: DEFAULT_SLAB,
      parts: [{ id: newVolumeId("pt"), name: "Teil 1", a: 0, b: 0 }],
    })),
    roof: {
      kind: "none",
      length: 0,
      width: 0,
      pitch: 0,
      ridge: 0,
      ridgeHeight: null,
      kneeWall: 0,
      developed: false,
    },
  };
}

/** Zahl deutsch, zwei Stellen; halbe Zentimeter mit dritter Stelle (8,755 → „8,755“). */
export function formatVolumeMeasure(v: number): string {
  const v3 = Math.round(v * 1000) / 1000;
  if (Math.abs(v3 * 100 - Math.round(v3 * 100)) > 1e-6) return v3.toFixed(3).replace(".", ",");
  return v3.toFixed(2).replace(".", ",");
}

const f2 = (v: number) => r2(v).toFixed(2).replace(".", ",");
const deg = (v: number, d = 0) => `${v.toFixed(d).replace(".", ",")}°`;
const rad = (d: number) => (d * Math.PI) / 180;

export function computeRoof(roof: VolumeRoof): RoofResult | null {
  if (roof.kind === "none") return null;
  const problems: string[] = [];
  const L = roof.length;
  const B = roof.width;
  if (!ok(L) || !ok(B)) problems.push("Traufgrundfläche (Länge × Breite) fehlt.");
  if (ok(L) && ok(B) && B > L)
    problems.push("Breite ist größer als Länge: die Länge ist die Firstrichtung.");
  const angle = (v: number | undefined): v is number => ok(v) && v < 90;
  const ridgeLen = roof.ridge ?? 0;
  const run0 =
    roof.kind === "hip" && ok(L) && ok(ridgeLen) && ridgeLen < L ? (L - ridgeLen) / 2 : 0;
  const heightSource: RoofResult["heightSource"] = ok(roof.ridgeHeight)
    ? "manual"
    : roof.kind === "hip" && angle(roof.hipPitch)
      ? "hip"
      : "long";
  if (heightSource === "long" && !angle(roof.pitch))
    problems.push("Dachneigung oder Firsthöhe fehlt.");
  const h =
    heightSource === "manual"
      ? r2(roof.ridgeHeight!)
      : heightSource === "hip"
        ? run0 > 0
          ? r2(run0 * Math.tan(rad(roof.hipPitch!)))
          : 0
        : angle(roof.pitch) && ok(B)
          ? r2((B / 2) * Math.tan(rad(roof.pitch)))
          : 0;
  const manual = heightSource === "manual";
  const warnings: string[] = [];
  const toDeg = (v: number) => (Math.atan(v) * 180) / Math.PI;
  const longPitch =
    heightSource === "long"
      ? angle(roof.pitch)
        ? roof.pitch
        : null
      : h > 0 && ok(B)
        ? toDeg(h / (B / 2))
        : null;
  if (
    heightSource !== "long" &&
    longPitch !== null &&
    angle(roof.pitch) &&
    Math.abs(longPitch - roof.pitch) > 2
  ) {
    warnings.push(
      `Lange Dachflächen ergeben sich zu ${deg(longPitch, 1)}, gemessen ${deg(roof.pitch)} – Firstlänge oder Winkel prüfen.`,
    );
  }
  const lines: RoofResult["lines"] = [];
  let hipRun = 0;
  let hipPitch: number | null = null;
  if (roof.kind === "gable") {
    if (ok(L) && ok(B) && h > 0) {
      lines.push({
        key: "1",
        name: "Dachraum (Prisma)",
        calc: `${f2(B)} × ${f2(h)} / 2 × ${f2(L)}`,
        value: r2((B * h * L) / 2),
      });
    }
  } else {
    const ridge = roof.ridge ?? 0;
    if (!ok(ridge)) problems.push("Firstlänge fehlt.");
    else if (ok(L) && ridge >= L) problems.push("Firstlänge muss kleiner als die Länge sein.");
    if (ok(L) && ok(ridge) && ridge < L && ok(B) && h > 0) {
      hipRun = (L - ridge) / 2;
      hipPitch = heightSource === "hip" ? roof.hipPitch! : toDeg(h / hipRun);
      if (
        heightSource !== "hip" &&
        angle(roof.hipPitch) &&
        Math.abs(hipPitch - roof.hipPitch) > 2
      ) {
        warnings.push(
          `Walmflächen ergeben sich zu ${deg(hipPitch, 1)}, gemessen ${deg(roof.hipPitch)} – Firstlänge oder Winkel prüfen.`,
        );
      }
      const run = formatVolumeMeasure(hipRun);
      lines.push({
        key: "1",
        name: "Mittelteil (Prisma)",
        calc: `${f2(B)} × ${f2(h)} / 2 × ${f2(ridge)}`,
        value: r2((B * h * ridge) / 2),
      });
      lines.push({
        key: "2",
        name: "2 Walmspitzen (Pyramiden)",
        calc: `2 × ${f2(B)} × ${run} × ${f2(h)} / 3`,
        value: r2(2 * r2((B * hipRun * h) / 3)),
      });
    }
  }
  if (ok(roof.kneeWall) && ok(L) && ok(B)) {
    lines.push({
      key: String(lines.length + 1),
      name: "Kniestock",
      calc: `${f2(L)} × ${f2(B)} × ${f2(roof.kneeWall)}`,
      value: r2(L * B * roof.kneeWall),
    });
  }
  const volume = r2(lines.reduce((s, l) => s + l.value, 0));
  const share = roof.developed ? 1 : UNDEVELOPED_ROOF_SHARE;
  return {
    kind: roof.kind,
    height: h,
    heightFromPitch: !manual,
    heightSource,
    longPitch,
    warnings,
    hipRun,
    hipPitch,
    lines,
    volume,
    share,
    counted: r2(volume * share),
    problems,
  };
}

export function computeVolume(calc: VolumeCalc): VolumeResult {
  const problems: string[] = [];
  const storeys = calc.storeys.map((storey) => {
    const parts = storey.parts.map((p) => ({ ...p, area: r2((p.a || 0) * (p.b || 0)) }));
    const area = r2(parts.reduce((s, p) => s + p.area, 0));
    const height = r2((storey.clearHeight || 0) + (storey.slab || 0));
    if (area <= 0) problems.push(`${storey.name || "Geschoss"}: keine Grundfläche eingetragen.`);
    if (!ok(storey.clearHeight))
      problems.push(`${storey.name || "Geschoss"}: lichte Raumhöhe fehlt.`);
    return { storey, parts, area, height, volume: r2(area * height) };
  });
  const roof = computeRoof(calc.roof);
  if (roof) problems.push(...roof.problems.map((p) => `Dach: ${p}`));
  const total = r2(storeys.reduce((s, x) => s + x.volume, 0) + (roof?.counted ?? 0));
  return { storeys, roof, total, problems };
}

export const ROOF_LABEL: Record<VolumeRoof["kind"], string> = {
  none: "kein Dachraum (Flachdach)",
  gable: "Satteldach",
  hip: "Walmdach",
};

export { deg as formatDegree, f2 as formatVolumeNumber };
