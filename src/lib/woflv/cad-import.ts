/** Import der Novikov-CAD-Datei `.woflv.json` (Format „novikov.woflv“, Version 1).
 *
 *  Die CAD liefert je Raum Teilflächen und Abzüge mit Maßen und Form. Daraus entstehen die
 *  gewohnten Rechenweg-Zeilen (gleiche Schreibweise wie beim Excel-Import), damit Rechnung,
 *  Bearbeitung und PDF unverändert weiterlaufen. Die Geometrie bleibt am Raum (`cad`) für die Skizze.
 *
 *  Die App rechnet selbst nach (area.ts; Maße aus der CAD auf 3 Stellen, damit 4,38⁵ erhalten bleibt). Die Zahlen der CAD dienen nur als
 *  Gegenprobe; Abweichungen werden gemeldet (Schnittstellen-Entscheidung E3). */

import { isOvermeasured } from "./room-card";
import { z } from "zod";
import { roomArea, roundCommercial } from "./area";
import { PREFACE_FROM_PLANS, PREFACE_ON_SITE } from "./defaults";
import { prefaceFor } from "./project";
import type { ParsedRoom } from "./parse";
import type {
  AreaKind,
  CadDeductionKind,
  CadPoint,
  CadRoomGeometry,
  Factor,
  FloorItem,
  ObjectInfo,
} from "./types";

export const WOFLV_FORMAT = "novikov.woflv";
export const WOFLV_VERSION = 1;

const point = z.tuple([z.number(), z.number()]);
const polygon = z.array(point).min(3);
const shape = z.enum(["rect", "triangle"]);

const partSchema = z.object({
  index: z.number().int(),
  shape,
  a: z.number(),
  b: z.number(),
  area: z.number(),
  polygon,
});

const pieceSchema = z.object({
  index: z.number().int(),
  shape: shape.nullish(),
  a: z.number().nullish(),
  b: z.number().nullish(),
  area: z.number(),
  polygon: polygon.nullish(),
});

const deductionSchema = z.object({
  letter: z.string(),
  kind: z.string(),
  label: z.string().nullish(),
  percent: z.number(),
  area: z.number(),
  deducted: z.number(),
  pieces: z.array(pieceSchema).default([]),
});

const roomSchema = z.object({
  id: z.string(),
  number: z.string(),
  name: z.string(),
  floorId: z.string(),
  included: z.boolean(),
  problem: z.string().nullish(),
  areaKind: z.string().default("living"),
  roomFactor: z.number().default(1),
  frameAngleDeg: z.number().default(0),
  outline: z.array(point).default([]),
  parts: z.array(partSchema).default([]),
  netArea: z.number().default(0),
  roundingCorrection: z.number().default(0),
  deductions: z.array(deductionSchema).default([]),
  deductionSum: z.number().default(0),
  result: z.number().default(0),
  notes: z.array(z.string()).default([]),
});

export const woflvFileSchema = z.object({
  format: z.literal(WOFLV_FORMAT),
  version: z.number().int(),
  generator: z
    .object({
      app: z.string(),
      appVersion: z.string().optional(),
      projectSchema: z.number().optional(),
    })
    .partial()
    .optional(),
  exportedAt: z.string().optional(),
  calculation: z.enum(["woflv", "simple"]).optional(),
  project: z
    .object({
      name: z.string(),
      address: z.string(),
      client: z.string(),
      author: z.string(),
      surveyKind: z.enum(["onSite", "fromPlans"]),
      surveyDate: z.string(),
    })
    .partial()
    .default({}),
  floors: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      order: z.number().default(0),
      elevation: z.number().optional(),
    }),
  ),
  rooms: z.array(roomSchema),
  totals: z.object({ living: z.number(), usable: z.number() }).partial().optional(),
});

export type WoflvFile = z.infer<typeof woflvFileSchema>;
type FileRoom = WoflvFile["rooms"][number];

export class CadImportError extends Error {}

const KINDS: CadDeductionKind[] = [
  "chimney",
  "lining",
  "niche",
  "stair",
  "height_1_2",
  "height_below_1",
  "other",
  "room_share",
  "correction",
];

/** Bezeichnung in der App je Abzugsart; gleiche Namen wie in der Abzugsliste der Einstellungen. */
const APP_NAMES: Partial<Record<CadDeductionKind, string>> = {
  chimney: "Schornstein",
  niche: "Fensternische",
  height_1_2: "1-2 m Höhe",
  height_below_1: "kleiner 1 m Höhe",
};
const DEFAULT_LABELS: Record<CadDeductionKind, string> = {
  chimney: "Schornstein",
  lining: "Vormauerung",
  niche: "Nische",
  stair: "Treppe",
  height_1_2: "Höhe 1–2 m",
  height_below_1: "Höhe unter 1 m",
  other: "Schraffurabzug",
  room_share: "Raumanteil",
  correction: "Korrektur",
};

const FACTORS: Factor[] = ["0 %", "25 %", "50 %", "75 %", "100 %"];

/** Prozentwert → Faktor der App; Werte außerhalb der Liste bleiben offen und müssen gewählt werden. */
export function factorFromPercent(percent: number): Factor | undefined {
  const text = `${Math.round(percent * 1000) / 1000} %`;
  return FACTORS.find((f) => f === text);
}

/** 4.385 → „4,385“, 3.4 → „3,4“ (höchstens 4 Stellen, ohne Endnullen). */
export function formatLength(value: number): string {
  const text = (Math.round(value * 10000) / 10000).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  return text.replace(".", ",");
}

function measureText(item: {
  shape?: "rect" | "triangle" | null | undefined;
  a?: number | null | undefined;
  b?: number | null | undefined;
  area: number;
}): string {
  if (item.a == null || item.b == null) return `${formatLength(item.area)} m²`;
  const base = `${formatLength(item.a)} m x ${formatLength(item.b)} m`;
  return item.shape === "triangle" ? `${base} / 2` : base;
}

const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** Geschosse der Datei den Geschossen des Auftrags zuordnen (gleicher Name), fehlende anlegen. */
export function mapFloors(fileFloors: WoflvFile["floors"], existing: FloorItem[]) {
  const floors = [...existing];
  const idMap = new Map<string, string>();
  [...fileFloors]
    .sort((a, b) => a.order - b.order)
    .forEach((floor) => {
      const match = floors.find((f) => normalizeName(f.name) === normalizeName(floor.name));
      if (match) {
        idMap.set(floor.id, match.id);
        return;
      }
      let id = `floor-cad-${floor.id}`;
      while (floors.some((f) => f.id === id)) id += "-1";
      floors.push({ id, name: floor.name.trim() || "Geschoss" });
      idMap.set(floor.id, id);
    });
  return { floors, idMap };
}

/** Ein Raum der Datei → Rechenweg-Zeilen, Vorschläge und Geometrie. */
export function roomFromCad(room: FileRoom, floorId: string | undefined): ParsedRoom {
  const lines: string[] = [];
  const parts: CadRoomGeometry["parts"] = [];
  [...room.parts]
    .sort((a, b) => a.index - b.index)
    .forEach((part) => {
      parts.push({
        index: part.index,
        shape: part.shape,
        a: part.a,
        b: part.b,
        polygon: part.polygon as CadPoint[],
        line: lines.length,
      });
      lines.push(`${lines.length > 0 ? "+ " : ""}${measureText(part)}`);
    });

  const deductionFactors: Record<number, Factor> = {};
  const deductionNames: Record<number, string> = {};
  const deductions: CadRoomGeometry["deductions"] = [];
  if (room.deductions.length > 0) lines.push("Abzüge und Dachschrägen:");
  room.deductions.forEach((ded) => {
    const kind = (KINDS as string[]).includes(ded.kind) ? (ded.kind as CadDeductionKind) : "other";
    const label = ded.label?.trim() || DEFAULT_LABELS[kind];
    const name = APP_NAMES[kind] ?? label;
    // Kleine Schornsteine/Vormauerungen werden übermessen, auch wenn die CAD sie als Loch abzieht
    const factor = isOvermeasured(kind, ded.area) ? "0 %" : factorFromPercent(ded.percent);
    const pieces =
      ded.pieces.length > 0
        ? [...ded.pieces].sort((a, b) => a.index - b.index)
        : [{ index: 1, area: ded.area }];
    const geometry: CadRoomGeometry["deductions"][number] = {
      letter: ded.letter,
      kind,
      label,
      percent: ded.percent,
      pieces: [],
    };
    pieces.forEach((piece) => {
      const line = lines.length;
      lines.push(`- ${measureText(piece)}`);
      deductionNames[line] = name;
      if (factor) deductionFactors[line] = factor;
      geometry.pieces.push({
        index: piece.index,
        shape: "shape" in piece ? (piece.shape ?? null) : null,
        a: "a" in piece ? (piece.a ?? null) : null,
        b: "b" in piece ? (piece.b ?? null) : null,
        polygon:
          "polygon" in piece ? ((piece.polygon as CadPoint[] | null | undefined) ?? null) : null,
        line,
      });
    });
    deductions.push(geometry);
  });

  const areaKind: AreaKind =
    room.areaKind === "usable" || room.areaKind === "none" ? room.areaKind : "living";
  return {
    number: room.number.trim(),
    name: room.name.trim(),
    rawArea: roundCommercial(room.result),
    calculationLines: lines,
    ...(floorId ? { floorId } : {}),
    areaKind,
    factor: factorFromPercent(room.roomFactor * 100) ?? "100 %",
    deductionFactors,
    deductionNames,
    // Halbe Zentimeter aus der CAD bleiben erhalten (Nutzerentscheidung 04.12.2026)
    measureDigits: 3,
    cad: {
      sourceId: room.id,
      frameAngleDeg: room.frameAngleDeg,
      outline: room.outline as CadPoint[],
      parts,
      deductions,
      cadResult: room.result,
      notes: room.notes,
    },
  };
}

export interface CadImportResult {
  rooms: ParsedRoom[];
  floors: FloorItem[];
  /** Vorschläge für die Objektangaben (nur gefüllte Felder). */
  info: Partial<Pick<ObjectInfo, "objectName" | "address" | "customerName" | "prefaceVariant">> & {
    surveyDate?: string;
  };
  /** Räume, die die CAD nicht berechnen konnte (included = false). */
  excluded: { number: string; name: string; problem: string }[];
  /** Raumflächen, bei denen die eigene Rechnung von der CAD abweicht. */
  deviations: { number: string; name: string; app: number; cad: number }[];
  calculation?: "woflv" | "simple";
}

/** „2026-12-01“ → „01.12.2026“; anderes bleibt wie es ist. */
function germanDate(text: string): string {
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : text;
}

export function readWoflvJson(text: string, existingFloors: FloorItem[]): CadImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new CadImportError("Die Datei ist kein gültiges JSON.");
  }
  const head = raw as { format?: unknown; version?: unknown } | null;
  if (!head || head.format !== WOFLV_FORMAT) {
    throw new CadImportError(
      "Das ist keine WoFlV-Datei aus Novikov CAD (format „novikov.woflv“ fehlt).",
    );
  }
  if (typeof head.version === "number" && head.version > WOFLV_VERSION) {
    throw new CadImportError(
      `Die Datei hat Version ${head.version}; dieses Programm liest Version ${WOFLV_VERSION}. Bitte das WoFlV-Programm aktualisieren.`,
    );
  }
  const parsed = woflvFileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue ? issue.path.join(".") : "";
    throw new CadImportError(
      `Die Datei ist unvollständig oder fehlerhaft${where ? ` (${where}: ${issue!.message})` : ""}.`,
    );
  }
  const file = parsed.data;
  const { floors, idMap } = mapFloors(file.floors, existingFloors);

  const rooms: ParsedRoom[] = [];
  const excluded: CadImportResult["excluded"] = [];
  const deviations: CadImportResult["deviations"] = [];
  file.rooms.forEach((room) => {
    if (!room.included) {
      excluded.push({
        number: room.number,
        name: room.name,
        problem: room.problem?.trim() || "von der CAD nicht berechnet",
      });
      return;
    }
    const item = roomFromCad(room, idMap.get(room.floorId));
    rooms.push(item);
    const app = roomArea({
      calculationLines: item.calculationLines,
      rawArea: item.rawArea,
      deductionFactors: item.deductionFactors ?? {},
      // Vergleich mit Millimeter-Genauigkeit wie in der CAD; die Rundung auf halbe Zentimeter
      // ändert Flächen nur geringfügig und ist keine Abweichung
      measureDigits: "mm",
    });
    const cad = roundCommercial(room.result);
    if (Math.abs(app - cad) > 0.005)
      deviations.push({ number: item.number, name: item.name, app, cad });
  });

  const p = file.project;
  const info: CadImportResult["info"] = {};
  if (p.name?.trim()) info.objectName = p.name.trim();
  if (p.address?.trim()) info.address = p.address.trim();
  if (p.client?.trim()) info.customerName = p.client.trim();
  if (p.surveyKind) info.prefaceVariant = p.surveyKind;
  if (p.surveyDate?.trim()) info.surveyDate = germanDate(p.surveyDate.trim());

  return {
    rooms,
    floors,
    info,
    excluded,
    deviations,
    ...(file.calculation ? { calculation: file.calculation } : {}),
  };
}

/** Objektangaben aus der Datei übernehmen: nur leere Felder füllen; die Vorbemerkungen nur,
 *  solange sie noch dem unveränderten Standardtext entsprechen (eigene Texte bleiben stehen). */
export function applyCadInfo(info: ObjectInfo, suggestion: CadImportResult["info"]): ObjectInfo {
  const next = { ...info };
  if (!next.objectName.trim() && suggestion.objectName) next.objectName = suggestion.objectName;
  if (!next.address.trim() && suggestion.address) next.address = suggestion.address;
  if (!next.customerName?.trim() && suggestion.customerName)
    next.customerName = suggestion.customerName;
  const untouched = next.prefaceText === PREFACE_ON_SITE || next.prefaceText === PREFACE_FROM_PLANS;
  if (untouched && suggestion.prefaceVariant) {
    next.prefaceVariant = suggestion.prefaceVariant;
    next.prefaceText = prefaceFor(suggestion.prefaceVariant);
  }
  if (untouched && next.prefaceVariant === "onSite" && suggestion.surveyDate) {
    next.prefaceText = next.prefaceText.replace(
      /^Aufmaß erfolgte? am: *$/m,
      `Aufmaß erfolgte am: ${suggestion.surveyDate}`,
    );
  }
  return next;
}

export const isWoflvJsonFile = (file: { name: string }) => /\.json$/i.test(file.name);
