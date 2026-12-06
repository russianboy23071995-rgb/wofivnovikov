/** Raumskizze aus der Geometrie von Novikov CAD (RoomItem.cad), wie im Entwurf „WoFlV Raumkarte“:
 *  Umriss, Teilflächen 1, 2 … (gestrichelte Trennlinien), Abzüge A, B, C₁ … farbig schraffiert,
 *  Kettenbemaßung an den Außenkanten der Umrisshülle (geteilt an den Ecken der Teilflächen).
 *
 *  Reine Funktion: liefert ein Zeichenmodell in SVG-Einheiten; die Darstellung macht RoomSketch.tsx. */

import { MIN_PART_AREA, roundCommercial, roundMeasure } from "./area";
import type { CadDeductionKind, CadPoint, CadRoomGeometry } from "./types";

/** Farben je Abzugsart: Strich der Schraffur, heller Grund, Schrift des Buchstabens. */
export const DEDUCTION_COLORS: Record<
  CadDeductionKind,
  { hatch: string; fill: string; text: string }
> = {
  chimney: { hatch: "#6B4F3A", fill: "#EADFD6", text: "#6B4F3A" },
  height_1_2: { hatch: "#E07A1F", fill: "#FCE9D6", text: "#A4520C" },
  height_below_1: { hatch: "#2F6BD8", fill: "#DCE7FB", text: "#1F55B8" },
  lining: { hatch: "#7B4FC9", fill: "#E9E1F7", text: "#5B34A8" },
  niche: { hatch: "#148A7E", fill: "#D5EFEB", text: "#0E6B62" },
  stair: { hatch: "#C2366B", fill: "#FBE0EA", text: "#9C2654" },
  other: { hatch: "#6B6B6B", fill: "#EEEEEE", text: "#444444" },
  room_share: { hatch: "#6B6B6B", fill: "#EEEEEE", text: "#444444" },
  correction: { hatch: "#6B6B6B", fill: "#EEEEEE", text: "#444444" },
};

export interface SketchLabel {
  x: number;
  y: number;
  text: string;
  sub?: string;
}

export interface SketchDimension {
  /** Maßlinie */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Mitte der Querstriche (je Teilungspunkt) */
  ticks: [number, number][];
  /** Ausrichtung der Querstriche: quer zur Maßlinie */
  vertical: boolean;
  side: "top" | "bottom" | "left" | "right";
  texts: { x: number; y: number; rotate: number; whole: string; sup?: string }[];
}

export interface SketchModel {
  width: number;
  height: number;
  outline: string;
  parts: { points: string; label: SketchLabel & { anchor: "end" | "middle" } }[];
  deductions: {
    kind: CadDeductionKind;
    pieces: { points: string; label: SketchLabel }[];
  }[];
  dimensions: SketchDimension[];
  kinds: CadDeductionKind[];
}

const PAD = 34;
const MAX_W = 220;
const MAX_H = 250;
const MAX_SCALE = 56;
const DIM_OFFSET = 16;
const TEXT_OFFSET = 6;
const EPS = 1e-6;
/** Zeichenungenauigkeiten unter 1 cm: Kante gilt noch als Außenkante, kürzere Maßteile entfallen. */
const DIM_TOL = 0.01;

/** Maß in m, auf halbe Zentimeter gerundet; die dritte Stelle (immer 5) hochgestellt: 4,385 → „4,38“ + „5“. */
export function measureParts(value: number): { whole: string; sup?: string } {
  const v3 = roundMeasure(value, 3);
  const text = v3.toFixed(3).replace(".", ",");
  if (text.endsWith("0")) return { whole: v3.toFixed(2).replace(".", ",") };
  return { whole: text.slice(0, -1), sup: text.slice(-1) };
}

function bounds(points: CadPoint[]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

function polygonArea(points: CadPoint[]): number {
  let a = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    a += p[0] * q[1] - q[0] * p[1];
  });
  return a / 2;
}

function centroid(points: CadPoint[]): CadPoint {
  let a = 0;
  let cx = 0;
  let cy = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    const cross = p[0] * q[1] - q[0] * p[1];
    a += cross;
    cx += (p[0] + q[0]) * cross;
    cy += (p[1] + q[1]) * cross;
  });
  if (Math.abs(a) < EPS) {
    const n = points.length || 1;
    return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

const SUB_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
export const subscript = (n: number) => String(n).replace(/\d/g, (d) => SUB_DIGITS[Number(d)]!);

export function buildSketch(cad: CadRoomGeometry): SketchModel | null {
  const outline = cad.outline.length >= 3 ? cad.outline : cad.parts.flatMap((p) => p.polygon);
  if (outline.length < 3) return null;
  const b = bounds(outline);
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  if (w < EPS || h < EPS) return null;
  const s = Math.min(MAX_W / w, MAX_H / h, MAX_SCALE);
  const X = (x: number) => PAD + (x - b.minX) * s;
  const Y = (y: number) => PAD + (b.maxY - y) * s;
  const pts = (poly: CadPoint[]) => poly.map(([x, y]) => `${r(X(x))},${r(Y(y))}`).join(" ");

  // Teilflächen unter 0,01 m² (Zeichenungenauigkeit) weder zeichnen noch nummerieren
  const keptParts = cad.parts.filter((p) => Math.abs(polygonArea(p.polygon)) >= MIN_PART_AREA);
  const parts = keptParts.map((part, n) => {
    const pb = bounds(part.polygon);
    if (part.shape === "triangle") {
      const [cx, cy] = centroid(part.polygon);
      return {
        points: pts(part.polygon),
        label: {
          x: r(X(cx)),
          y: r(Y(cy) + 4.5),
          text: String(n + 1),
          anchor: "middle" as const,
        },
      };
    }
    // Rechteck: Nummer in die untere rechte Ecke, wie im Entwurf
    return {
      points: pts(part.polygon),
      label: {
        x: r(X(pb.maxX) - 7),
        y: r(Y(pb.minY) - 7),
        text: String(n + 1),
        anchor: "end" as const,
      },
    };
  });

  // Hindernisse für Buchstaben: alle Abzugsstücke, Teilflächen-Nummern und bereits gesetzte Buchstaben
  type Box = { x0: number; y0: number; x1: number; y1: number };
  const boxOf = (poly: CadPoint[]): Box => {
    const pb = bounds(poly);
    return { x0: X(pb.minX), x1: X(pb.maxX), y0: Y(pb.maxY), y1: Y(pb.minY) };
  };
  const hits = (a: Box, c: Box) =>
    a.x0 < c.x1 + 1 && a.x1 > c.x0 - 1 && a.y0 < c.y1 + 1 && a.y1 > c.y0 - 1;
  const frame: Box = { x0: X(b.minX), x1: X(b.maxX), y0: Y(b.maxY), y1: Y(b.minY) };
  const pieceBoxes = cad.deductions.flatMap((ded, di) =>
    ded.pieces
      .filter((p) => p.polygon && p.polygon.length >= 3)
      .map((p) => ({ owner: `${di}:${p.index}`, box: boxOf(p.polygon!) })),
  );
  const placed: Box[] = parts.map((p) => ({
    x0: p.label.x - (p.label.anchor === "end" ? 12 : 6),
    x1: p.label.x + (p.label.anchor === "end" ? 0 : 6),
    y0: p.label.y - 10,
    y1: p.label.y + 2,
  }));

  const deductions = cad.deductions
    .map((ded, di) => {
      const drawn = ded.pieces.filter((p) => p.polygon && p.polygon.length >= 3);
      return {
        kind: ded.kind,
        pieces: drawn.map((piece) => {
          const [cx, cy] = centroid(piece.polygon!);
          const pb = bounds(piece.polygon!);
          const pw = (pb.maxX - pb.minX) * s;
          const ph = (pb.maxY - pb.minY) * s;
          const lw = ded.pieces.length > 1 ? 30 : 20;
          const own = `${di}:${piece.index}`;
          const box = (x: number, y: number): Box => ({
            x0: x - lw / 2,
            x1: x + lw / 2,
            y0: y - 9,
            y1: y + 9,
          });
          let lx = X(cx);
          let ly = Y(cy);
          // Zu kleines Stück (Schornstein, Vormauerung): Buchstabe daneben, zur Raummitte hin,
          // und nicht auf einem anderen Abzug oder Buchstaben
          if (pw < lw + 2 || ph < 18) {
            const dx = X((b.minX + b.maxX) / 2) - lx;
            const dy = Y((b.minY + b.maxY) / 2) - ly;
            const sideways =
              Math.abs(dx) * (ph < 18 && pw >= lw + 2 ? 0 : 1) >=
              Math.abs(dy) * (pw < lw + 2 && ph >= 18 ? 0 : 1);
            const hx: [number, number] = [Math.sign(dx || 1), 0];
            const vy: [number, number] = [0, Math.sign(dy || 1)];
            const dirs: [number, number][] = sideways
              ? [hx, vy, [0, -vy[1]], [-hx[0], 0]]
              : [vy, hx, [-hx[0], 0], [0, -vy[1]]];
            const clamp = (x: number, y: number): [number, number] => [
              Math.min(Math.max(x, frame.x0 + lw / 2 + 1), frame.x1 - lw / 2 - 1),
              Math.min(Math.max(y, frame.y0 + 10), frame.y1 - 10),
            ];
            const free = (x: number, y: number, inside: boolean) => {
              const c = box(x, y);
              if (
                inside &&
                (c.x0 < frame.x0 || c.x1 > frame.x1 || c.y0 < frame.y0 || c.y1 > frame.y1)
              )
                return false;
              return (
                !pieceBoxes.some((o) => o.owner !== own && hits(c, o.box)) &&
                !placed.some((o) => hits(c, o))
              );
            };
            const candidates: [number, number][] = [];
            // erst alle Richtungen dicht am Stück, dann schrittweise weiter weg
            for (let extra = 0; extra <= 40; extra += 4) {
              dirs.forEach(([ux, uy]) => {
                const x = lx + ux * (pw / 2 + lw / 2 + 3 + extra);
                const y = ly + uy * (ph / 2 + 9 + 3 + extra);
                candidates.push(clamp(x, y));
              });
            }
            const pick =
              candidates.find(([x, y]) => free(x, y, true)) ??
              candidates.find(([x, y]) => free(x, y, false)) ??
              candidates[0]!;
            [lx, ly] = pick;
          }
          placed.push(box(lx, ly));
          return {
            points: pts(piece.polygon!),
            label: {
              x: r(lx),
              y: r(ly),
              text: ded.letter,
              ...(ded.pieces.length > 1 ? { sub: String(piece.index) } : {}),
            },
          };
        }),
      };
    })
    .filter((d) => d.pieces.length > 0);

  // Kettenbemaßung: nur Kanten auf der Umrisshülle, geteilt an den Ecken der Teilflächen
  const splitPoints = keptParts.flatMap((p) => p.polygon);
  const dimensions: SketchDimension[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    // fast waagerecht/senkrecht (z. B. 89,99° gezeichnet): Versatz unter 1 cm über die Kantenlänge
    const horizontal = Math.abs(p[1] - q[1]) < DIM_TOL && Math.abs(p[0] - q[0]) >= DIM_TOL;
    const vertical = Math.abs(p[0] - q[0]) < DIM_TOL && Math.abs(p[1] - q[1]) >= DIM_TOL;
    if (!horizontal && !vertical) return;
    // Kanten unter 1 cm (Versatz aus der Zeichnung) nicht bemaßen
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < DIM_TOL) return;
    let side: "top" | "bottom" | "left" | "right" | null = null;
    if (horizontal && Math.abs(p[1] - b.maxY) < DIM_TOL) side = "top";
    else if (horizontal && Math.abs(p[1] - b.minY) < DIM_TOL) side = "bottom";
    else if (vertical && Math.abs(p[0] - b.minX) < DIM_TOL) side = "left";
    else if (vertical && Math.abs(p[0] - b.maxX) < DIM_TOL) side = "right";
    if (!side) return;
    // Koordinate entlang der Kante
    const along = (pt: CadPoint) => (horizontal ? pt[0] : pt[1]);
    const lo = Math.min(along(p), along(q));
    const hi = Math.max(along(p), along(q));
    const fixed = horizontal ? p[1] : p[0];
    const stops = [lo, hi];
    splitPoints.forEach((pt) => {
      const onLine = horizontal
        ? Math.abs(pt[1] - fixed) < DIM_TOL
        : Math.abs(pt[0] - fixed) < DIM_TOL;
      const t = along(pt);
      if (onLine && t > lo + EPS && t < hi - EPS) stops.push(t);
    });
    // Teilungspunkte, die weniger als 1 cm auseinanderliegen, zusammenfassen (Enden bleiben)
    const sorted = [...new Set(stops.map((t) => Math.round(t * 1e6) / 1e6))]
      .sort((a, c) => a - c)
      .filter(
        (t, k, all) =>
          k === 0 || k === all.length - 1 || (t - all[k - 1]! >= DIM_TOL && hi - t >= DIM_TOL),
      );

    if (horizontal) {
      // alle Maßlinien einer Seite auf gleicher Höhe, auch bei Versatz unter 1 cm
      const y = side === "top" ? PAD - DIM_OFFSET : Y(b.minY) + DIM_OFFSET;
      const ty = side === "top" ? y - TEXT_OFFSET : y + TEXT_OFFSET + 10;
      dimensions.push({
        x1: r(X(lo)),
        y1: r(y),
        x2: r(X(hi)),
        y2: r(y),
        vertical: false,
        side,
        ticks: sorted.map((t) => [r(X(t)), r(y)]),
        texts: sorted.slice(1).map((t, k) => ({
          x: r((X(sorted[k]!) + X(t)) / 2),
          y: r(ty),
          rotate: 0,
          ...measureParts(t - sorted[k]!),
        })),
      });
    } else {
      const x = side === "left" ? PAD - DIM_OFFSET : X(b.maxX) + DIM_OFFSET;
      // gedrehte Schrift wächst nach außen: links (−90°) zur Linie hin versetzt, rechts (+90°) knapp neben die Linie
      const tx = side === "left" ? x - TEXT_OFFSET : x + 4;
      dimensions.push({
        x1: r(x),
        y1: r(Y(hi)),
        x2: r(x),
        y2: r(Y(lo)),
        vertical: true,
        side,
        ticks: sorted.map((t) => [r(x), r(Y(t))]),
        texts: sorted.slice(1).map((t, k) => ({
          x: r(tx),
          y: r((Y(sorted[k]!) + Y(t)) / 2),
          rotate: side === "left" ? -90 : 90,
          ...measureParts(t - sorted[k]!),
        })),
      });
    }
  });

  // Gegenüberliegende Seite mit gleicher Kette (gleiche Maße, z. B. Rechteck) nur einmal bemaßen: oben/links bleiben
  const key = (d: SketchDimension) =>
    d.vertical
      ? `v:${Math.round(Math.max(d.y1, d.y2) / 4)}:${d.texts.map((t) => t.whole + (t.sup ?? "")).join("|")}`
      : `h:${Math.round(Math.min(d.x1, d.x2) / 4)}:${d.texts.map((t) => t.whole + (t.sup ?? "")).join("|")}`;
  const firstSide = new Set(
    dimensions.filter((d) => d.side === "top" || d.side === "left").map(key),
  );
  const shown = dimensions.filter(
    (d) => d.side === "top" || d.side === "left" || !firstSide.has(key(d)),
  );

  return {
    width: r(w * s + 2 * PAD),
    height: r(h * s + 2 * PAD),
    outline: pts(outline),
    parts,
    deductions,
    dimensions: shown,
    kinds: [...new Set(deductions.map((d) => d.kind))],
  };
}

function r(v: number) {
  return Math.round(v * 10) / 10;
}
