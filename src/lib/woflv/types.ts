export type AreaKind = "living" | "usable" | "none";

export type Factor = "0 %" | "25 %" | "50 %" | "75 %" | "100 %";

/** Kennung eines Abzugs aus Novikov CAD (`.woflv.json`); unbekannte Werte gelten als `other`. */
export type CadDeductionKind =
  | "chimney"
  | "lining"
  | "niche"
  | "stair"
  | "height_1_2"
  | "height_below_1"
  | "other"
  | "room_share"
  | "correction";

export type CadPoint = [number, number];

/** Geometrie eines Raums aus Novikov CAD, im Rechenrahmen (Meter, y nach oben); Grundlage der Skizze. */
export interface CadRoomGeometry {
  /** Element-ID in der CAD (für späteren Abgleich). */
  sourceId: string;
  frameAngleDeg: number;
  outline: CadPoint[];
  /** Teilflächen 1, 2 …; `line` = Index in calculationLines. */
  parts: {
    index: number;
    shape: "rect" | "triangle";
    a: number;
    b: number;
    polygon: CadPoint[];
    line: number;
  }[];
  /** Abzüge A, B, C …; jedes Stück ist eine eigene Abzugszeile (`line`). */
  deductions: {
    letter: string;
    kind: CadDeductionKind;
    label: string;
    percent: number;
    pieces: {
      index: number;
      shape: "rect" | "triangle" | null;
      a: number | null;
      b: number | null;
      polygon: CadPoint[] | null;
      line: number;
    }[];
  }[];
  /** Ergebnis der CAD (Gegenprobe), m². */
  cadResult: number;
  notes: string[];
}

export interface RoomItem {
  id: string;
  number: string;
  name: string;
  rawArea: number;
  calculationLines: string[];
  floorId: string;
  areaKind: AreaKind;
  factor: Factor;
  /** Anrechnungsfaktor für Abzüge und Dachschrägen (manuell nachtragen). */
  deductionFactor: Factor;
  /** Raumfaktor bewusst geändert (Haken „Ändern“): Grundfläche × Faktor, Abzüge bleiben.
   *  Ohne Haken und ohne Terrasse zählt der Raum zu 100 %. */
  factorChanged?: boolean;
  /** Anrechnungsfaktor je Abzugszeile (Schlüssel = Index in calculationLines). */
  deductionFactors?: Record<number, Factor>;
  /** Bezeichnung je Abzugszeile (z. B. Fensternische), Schlüssel = Index in calculationLines. */
  deductionNames?: Record<number, string>;
  /** Terrasse: Grundfläche × Raumfaktor, Abzüge entfallen. */
  terrace?: boolean;
  /** Vom Nutzer bewusst gesetzte Felder (Pflicht vor dem Export). */
  confirmed?: { floor?: boolean; kind?: boolean; factor?: boolean };
  /** Nachkommastellen, auf die jedes Maß vor dem Rechnen gerundet wird (Standard 2).
   *  Räume aus Novikov CAD: 3, damit halbe Zentimeter (4,38⁵) erhalten bleiben. */
  measureDigits?: 2 | 3;
  /** Nur bei Import aus Novikov CAD (`.woflv.json`). */
  cad?: CadRoomGeometry;
}

export interface FloorItem {
  id: string;
  name: string;
}

export interface ObjectInfo {
  objectName: string;
  address: string;
  objectDescription: string;
  prefaceVariant: "onSite" | "fromPlans";
  prefaceText: string;
  footerLocation: string;
  footerDate: string;
  /** Auftraggeber (Name) für Angebot und Rechnung. */
  customerName?: string;
  /** Anschrift des Auftraggebers (mehrzeilig). */
  customerAddress?: string;
  /** Leistung / Auftragsbezeichnung, z. B. „Wohnflächenberechnung nach WoFlV“. */
  orderTitle?: string;
  /** PDF-Layout: „raumkarte“ (Standard, Entwurf 04.12.2026) oder „classic“ (eine Tabellenzeile je Raum). */
  layout?: "raumkarte" | "classic";
}

/** Umbauter Raum (optional, DIN 277 von 1950, vereinfacht). Maße in m. */
export interface VolumeStorey {
  id: string;
  name: string;
  /** Außenmaße als Rechtecke a × b */
  parts: { id: string; name: string; a: number; b: number }[];
  clearHeight: number;
  /** Decke inkl. Fußbodenaufbau */
  slab: number;
}

export interface VolumeRoof {
  kind: "none" | "gable" | "hip";
  /** Traufgrundfläche: Länge in Firstrichtung × Breite */
  length: number;
  width: number;
  /** Neigung der langen Dachflächen in Grad */
  pitch: number;
  /** Walmdach: Neigung der Walmflächen in Grad; mit der Firstlänge ergibt sie die Firsthöhe */
  hipPitch?: number;
  /** Walmdach: Firstlänge */
  ridge?: number;
  /** Firsthöhe über Traufe von Hand (sonst aus der Neigung) */
  ridgeHeight?: number | null;
  kneeWall?: number;
  /** ausgebauter Dachraum zählt voll, sonst ein Drittel */
  developed: boolean;
}

export interface VolumeCalc {
  enabled: boolean;
  storeys: VolumeStorey[];
  roof: VolumeRoof;
  /** Hinweis im PDF (z. B. Herkunft der Maße) */
  note?: string;
}

export interface ProjectState {
  info: ObjectInfo;
  floors: FloorItem[];
  rooms: RoomItem[];
  /** Umbauter Raum – nur im PDF, wenn `enabled`. */
  volume?: VolumeCalc;
  /** Verknüpftes Angebot (Tabelle angebote). */
  offerId?: string;
}
