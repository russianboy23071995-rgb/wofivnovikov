export type AreaKind = "living" | "usable" | "none";

export type Factor = "0 %" | "25 %" | "50 %" | "75 %" | "100 %";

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
  /** Anrechnungsfaktor je Abzugszeile (Schlüssel = Index in calculationLines). */
  deductionFactors?: Record<number, Factor>;
  /** Bezeichnung je Abzugszeile (z. B. Fensternische), Schlüssel = Index in calculationLines. */
  deductionNames?: Record<number, string>;
  /** Terrasse: Grundfläche × Raumfaktor, Abzüge entfallen. */
  terrace?: boolean;
  /** Vom Nutzer bewusst gesetzte Felder (Pflicht vor dem Export). */
  confirmed?: { floor?: boolean; kind?: boolean; factor?: boolean };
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
}

export interface ProjectState {
  info: ObjectInfo;
  floors: FloorItem[];
  rooms: RoomItem[];
  /** Verknüpftes Angebot (Tabelle angebote). */
  offerId?: string;
}
