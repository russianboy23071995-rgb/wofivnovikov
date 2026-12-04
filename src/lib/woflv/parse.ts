/** Import der Archicad-WoFlV-Rohdaten (Excel) im Browser. */

import * as XLSX from "xlsx";
import type { AreaKind, CadRoomGeometry, Factor, RoomItem } from "./types";

export interface ParsedRoom {
  number: string;
  name: string;
  rawArea: number;
  calculationLines: string[];
  /** Nur aus `.woflv.json` (Novikov CAD): Vorschläge und Geometrie. */
  floorId?: string;
  areaKind?: AreaKind;
  factor?: Factor;
  deductionFactors?: RoomItem["deductionFactors"];
  deductionNames?: RoomItem["deductionNames"];
  cad?: CadRoomGeometry;
  measureDigits?: 2 | 3;
}

const COL_LABEL = 0;
const COL_TEXT = 1;
const COL_AREA_PREVIEW = 2;

const CALC_LINE = /^\d+:$/;
const END_MARKERS = ["Summe Wohnfläche", "Summe Nutzfläche", "Wohnungen in dem"];

type Grid = (string | number | null | undefined)[][];

function cell(grid: Grid, row: number, col: number): string {
  const value = grid[row]?.[col];
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  return text === "nan" || text === "None" ? "" : text;
}

function parseGermanFloat(text: string): number {
  if (!text) return 0;
  const normalized = text.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

function isRoomLabel(label: string): boolean {
  if (!label) return false;
  return /^[RE]-\d+/i.test(label.trim()) || /^\d{1,4}$/.test(label.trim());
}

function trimGermanNumber(value: string): string {
  const text = value.trim();
  if (!text.includes(",")) return text;
  const [whole = "", frac = ""] = text.split(",");
  const trimmed = frac.replace(/0+$/, "");
  return trimmed ? `${whole},${trimmed}` : whole;
}

/** "0,9850 * 1,4016 / 2" -> "0,985 m x 1,4016 m / 2" */
function formatFormula(formula: string): string {
  let text = formula.trim();
  if (!text) return "";

  let divSuffix = "";
  if (text.includes("/")) {
    const index = text.lastIndexOf("/");
    const divisor = text.slice(index + 1).trim();
    if (/^\d+$/.test(divisor)) {
      text = text.slice(0, index).trim();
      divSuffix = ` / ${divisor}`;
    }
  }

  const parts = text
    .split("*")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return formula;

  return parts.map((part) => `${trimGermanNumber(part)} m`).join(" x ") + divSuffix;
}

function isEndMarker(label: string): boolean {
  return END_MARKERS.some((marker) => label.includes(marker));
}

function findDataStart(grid: Grid): number | null {
  for (let row = 0; row < Math.min(40, grid.length); row++) {
    const headerNr = cell(grid, row, COL_LABEL).toLowerCase().replace(/\./g, "");
    const headerName = cell(grid, row, COL_TEXT).toLowerCase();
    if (headerNr !== "nr" || !headerName.includes("raumbeschreibung")) continue;
    for (const candidate of [row + 2, row + 1]) {
      if (isRoomLabel(cell(grid, candidate, COL_LABEL)) && cell(grid, candidate, COL_TEXT)) {
        return candidate;
      }
    }
  }
  return null;
}

function parseRoomBlock(grid: Grid, startRow: number): { room: ParsedRoom; next: number } {
  const number = cell(grid, startRow, COL_LABEL);
  const name = cell(grid, startRow, COL_TEXT);
  const rawArea = parseGermanFloat(cell(grid, startRow, COL_AREA_PREVIEW));

  const calculationLines: string[] = [];
  let row = startRow + 1;
  let inDeduction = false;

  while (row < grid.length) {
    const label = cell(grid, row, COL_LABEL);

    if (isRoomLabel(label)) break;
    if (label && isEndMarker(label)) break;

    if (label === "Fläche") {
      inDeduction = false;
      row += 1;
      continue;
    }
    if (label.toLowerCase() === "schraffurabzug") {
      calculationLines.push("Abzüge und Dachschrägen:");
      inDeduction = true;
      row += 1;
      continue;
    }
    if (label.startsWith("Summe") || label.startsWith("Rundungskorrektur")) {
      row += 1;
      continue;
    }
    if (CALC_LINE.test(label)) {
      const formula = cell(grid, row, COL_TEXT);
      if (formula) {
        let line = formatFormula(formula);
        if (inDeduction) {
          line = `- ${line}`;
        } else if (
          calculationLines.length > 0 &&
          !(calculationLines[calculationLines.length - 1] ?? "").startsWith("Abzüge")
        ) {
          line = `+ ${line}`;
        }
        calculationLines.push(line);
      }
      row += 1;
      continue;
    }
    row += 1;
  }

  return {
    room: { number, name, rawArea: Math.round(rawArea * 100) / 100, calculationLines },
    next: row,
  };
}

function parseGrid(grid: Grid): ParsedRoom[] {
  const rooms: ParsedRoom[] = [];
  let row = findDataStart(grid) ?? 0;

  while (row < grid.length) {
    const label = cell(grid, row, COL_LABEL);
    if (!isRoomLabel(label)) {
      row += 1;
      continue;
    }
    const name = cell(grid, row, COL_TEXT);
    if (!name) {
      row += 1;
      continue;
    }
    const { room, next } = parseRoomBlock(grid, row);
    rooms.push(room);
    row = next;
  }

  return rooms;
}

export async function parseWoflvWorkbook(file: File): Promise<ParsedRoom[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  let best: ParsedRoom[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const grid = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
      header: 1,
      raw: false,
      defval: null,
      blankrows: true,
    }) as Grid;
    const rooms = parseGrid(grid);
    if (rooms.length > best.length) best = rooms;
  }

  return best;
}
