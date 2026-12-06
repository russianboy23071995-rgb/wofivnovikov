import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import {
  applyCadInfo,
  CadImportError,
  factorFromPercent,
  formatLength,
  readWoflvJson,
} from "./cad-import";
import { roomArea, sumAreas } from "./area";
import { newRoom } from "./merge";
import { emptyProject, normalizeProject, updatePreface } from "./project";
import { LEGACY_PREFACE_FROM_PLANS, LEGACY_PREFACE_ON_SITE, PREFACE_FROM_PLANS, PREFACE_ON_SITE } from "./defaults";
import { toCalcLines } from "./format";

const fixture = readFileSync(
  new URL("./fixtures/musterberechnung.woflv.json", import.meta.url),
  "utf8",
);
const baseFloors = emptyProject().floors;

test("Längen: halbe Zentimeter bleiben sichtbar, keine Endnullen", () => {
  assert.equal(formatLength(4.385), "4,385");
  assert.equal(formatLength(3.4), "3,4");
  assert.equal(formatLength(6), "6");
  assert.equal(formatLength(0.20000001), "0,2");
});

test("Faktor aus Prozent nur für Werte der Liste", () => {
  assert.equal(factorFromPercent(50), "50 %");
  assert.equal(factorFromPercent(100), "100 %");
  assert.equal(factorFromPercent(30), undefined);
});

test("Musterberechnung: Räume, Geschosse, Flächenarten", () => {
  const result = readWoflvJson(fixture, baseFloors);
  assert.deepEqual(
    result.rooms.map((r) => r.number),
    ["R-001", "R-002", "R-003", "R-004", "R-005"],
  );
  // Geschosse nach Namen zugeordnet, keine neuen angelegt
  assert.equal(result.floors.length, baseFloors.length);
  const floorName = (id?: string) => result.floors.find((f) => f.id === id)?.name;
  assert.deepEqual(
    result.rooms.map((r) => floorName(r.floorId)),
    ["Kellergeschoss", "Erdgeschoss", "Erdgeschoss", "Dachgeschoss", "Dachgeschoss"],
  );
  assert.deepEqual(
    result.rooms.map((r) => r.areaKind),
    ["usable", "living", "usable", "living", "usable"],
  );
  assert.deepEqual(result.info, {
    objectName: "Musterberechnung",
    address: "Musterweg 3d, 22179 Hamburg",
    customerName: "Max Mustermann",
    prefaceVariant: "onSite",
    surveyDate: "01.12.2026",
  });
  assert.equal(result.calculation, "simple");
});

test("Rechenweg-Zeilen wie beim Excel-Import, Abzüge mit Name und Faktor", () => {
  const r4 = readWoflvJson(fixture, baseFloors).rooms[3]!;
  assert.deepEqual(r4.calculationLines, [
    "4,385 m x 3,4 m",
    "+ 2,1 m x 1,9 m",
    "Abzüge und Dachschrägen:",
    "- 0,5 m x 0,45 m",
    "- 4,385 m x 0,8 m",
    "- 1,2 m x 0,45 m",
    "- 2,685 m x 0,45 m",
  ]);
  assert.deepEqual(r4.deductionNames, {
    3: "Schornstein",
    4: "1-2 m Höhe",
    5: "kleiner 1 m Höhe",
    6: "kleiner 1 m Höhe",
  });
  assert.deepEqual(r4.deductionFactors, { 3: "100 %", 4: "50 %", 5: "100 %", 6: "100 %" });
  // Geometrie für die Skizze: Buchstaben, Stücke C₁/C₂, Verweis auf die Zeilen
  const cad = r4.cad!;
  assert.deepEqual(
    cad.deductions.map((d) => d.letter),
    ["A", "B", "C"],
  );
  assert.deepEqual(
    cad.deductions[2]!.pieces.map((p) => [p.index, p.line]),
    [
      [1, 5],
      [2, 6],
    ],
  );
  assert.deepEqual(
    cad.parts.map((p) => p.line),
    [0, 1],
  );
  assert.equal(cad.outline.length, 6);
});

test("Dreieck als a × b / 2", () => {
  const r2 = readWoflvJson(fixture, baseFloors).rooms[1]!;
  assert.deepEqual(r2.calculationLines, ["5,2 m x 4,1 m", "+ 1,2 m x 4,1 m / 2"]);
});

test("Eigene Rechnung mit 3 Stellen: Summen der Musterberechnung wie in der CAD", () => {
  const result = readWoflvJson(fixture, baseFloors);
  const rooms = result.rooms.map((r, i) => newRoom(r, i, "floor-0"));
  assert.ok(rooms.every((r) => r.measureDigits === 3));
  const areas = Object.fromEntries(rooms.map((r) => [r.number, roomArea(r)]));
  assert.deepEqual(areas, {
    "R-001": 20.7,
    "R-002": 23.78,
    "R-003": 18,
    "R-004": 15.17,
    "R-005": 4.8,
  });
  assert.deepEqual(result.deviations, []);
  assert.equal(sumAreas(rooms.filter((r) => r.areaKind === "living").map(roomArea)), 38.95);
  assert.equal(sumAreas(rooms.filter((r) => r.areaKind === "usable").map(roomArea)), 43.5);
});

test("Abweichung zur CAD wird gemeldet", () => {
  const doc = JSON.parse(fixture);
  doc.rooms[3].result = 15.3;
  const result = readWoflvJson(JSON.stringify(doc), baseFloors);
  assert.deepEqual(result.deviations, [
    { number: "R-004", name: "Wohnen / Essen", app: 15.17, cad: 15.3 },
  ]);
});

test("Anzeige im Rechenweg: dritte Stelle nur bei halben Zentimetern", () => {
  const r4 = readWoflvJson(fixture, baseFloors).rooms[3]!;
  const bodies = toCalcLines(r4.calculationLines, r4.measureDigits).map((l) => l.body);
  assert.ok(bodies.includes("4,385 m x 3,40 m"));
  assert.ok(bodies.includes("2,10 m x 1,90 m"));
  // Excel-Räume bleiben bei 2 Stellen
  assert.ok(toCalcLines(["4,385 m x 3,4 m"]).some((l) => l.body === "4,39 m x 3,40 m"));
});

test("Neuer Raum aus der CAD: Geschoss gesetzt, Art und Faktor noch zu bestätigen", () => {
  const room = newRoom(readWoflvJson(fixture, baseFloors).rooms[0]!, 0, "floor-0");
  assert.deepEqual(room.confirmed, { floor: true });
  assert.equal(room.floorId, "floor-0");
  assert.equal(room.factor, "100 %");
  assert.equal(room.cad?.sourceId, "el-r001");
});

test("Unbekanntes Geschoss wird angelegt, unbekannte Abzugsart gilt als „other“", () => {
  const doc = JSON.parse(fixture);
  doc.floors[2].name = "Spitzboden";
  doc.rooms[4].deductions[0].kind = "ganz_neu";
  doc.rooms[4].deductions[0].label = null;
  const result = readWoflvJson(JSON.stringify(doc), baseFloors);
  assert.equal(result.floors.length, baseFloors.length + 1);
  assert.equal(result.floors.at(-1)!.name, "Spitzboden");
  const r5 = result.rooms[4]!;
  assert.equal(r5.cad!.deductions[0]!.kind, "other");
  assert.equal(r5.deductionNames![2], "Schraffurabzug");
});

test("Nicht berechnete Räume werden gemeldet, nicht übernommen", () => {
  const doc = JSON.parse(fixture);
  doc.rooms[2].included = false;
  doc.rooms[2].problem = "Raum ohne R-Nummer";
  const result = readWoflvJson(JSON.stringify(doc), baseFloors);
  assert.equal(result.rooms.length, 4);
  assert.deepEqual(result.excluded, [
    { number: "R-003", name: "Garage", problem: "Raum ohne R-Nummer" },
  ]);
});

test("Faktor außerhalb der Liste bleibt offen; Korrektur ohne Maße als m²-Zeile", () => {
  const doc = JSON.parse(fixture);
  doc.rooms[0].deductions.push({
    letter: "B",
    kind: "correction",
    label: "Korrektur Putz",
    percent: 30,
    area: 0.12,
    deducted: 0.036,
    pieces: [{ index: 1, area: 0.12, polygon: null }],
  });
  const r1 = readWoflvJson(JSON.stringify(doc), baseFloors).rooms[0]!;
  assert.equal(r1.calculationLines.at(-1), "- 0,12 m²");
  assert.equal(r1.deductionFactors![4], undefined);
  assert.equal(r1.deductionNames![4], "Korrektur Putz");
});

test("Fehlerhafte Dateien werden mit Klartext abgewiesen", () => {
  assert.throws(
    () => readWoflvJson("{kein json", baseFloors),
    (e: unknown) => e instanceof CadImportError && /kein gültiges JSON/.test(e.message),
  );
  assert.throws(() => readWoflvJson('{"format":"anders"}', baseFloors), /keine WoFlV-Datei/);
  assert.throws(
    () => readWoflvJson('{"format":"novikov.woflv","version":2}', baseFloors),
    /Version 2/,
  );
  const doc = JSON.parse(fixture);
  delete doc.rooms[0].number;
  assert.throws(() => readWoflvJson(JSON.stringify(doc), baseFloors), /rooms\.0\.number/);
});

test("Objektangaben: nur leere Felder, Vorbemerkung mit Aufmaßdatum solange unverändert", () => {
  const { info } = readWoflvJson(fixture, baseFloors);
  const base = emptyProject().info;
  const filled = applyCadInfo({ ...base, address: "Eigene Adresse 1" }, info);
  assert.equal(filled.address, "Eigene Adresse 1");
  assert.equal(filled.objectName, "Musterberechnung");
  assert.equal(filled.customerName, "Max Mustermann");
  assert.match(filled.prefaceText, /^Aufmaß erfolgte am: 01\.12\.2026$/m);
  const own = applyCadInfo({ ...base, prefaceText: "Eigener Text" }, info);
  assert.equal(own.prefaceText, "Eigener Text");
  const plans = applyCadInfo(base, { prefaceVariant: "fromPlans", surveyDate: "01.12.2026" });
  assert.equal(plans.prefaceVariant, "fromPlans");
  assert.doesNotMatch(plans.prefaceText, /01\.12\.2026/);
});

test("Alte Vorgabe-Vorbemerkung wird beim Laden ersetzt, Aufmaßdatum bleibt", () => {
  const withDate = LEGACY_PREFACE_ON_SITE.replace("Aufmaß erfolgt am: ", "Aufmaß erfolgt am: 03.12.2026");
  const updated = updatePreface(withDate);
  assert.match(updated, /^Aufmaß erfolgte am: 03\.12\.2026$/m);
  assert.match(updated, /Vor-Ort-Aufmaßes erstellt/);
  assert.equal(updatePreface(LEGACY_PREFACE_FROM_PLANS), PREFACE_FROM_PLANS);
  assert.equal(updatePreface("Eigener Text"), "Eigener Text");
  assert.equal(normalizeProject({ info: { ...emptyProject().info, prefaceText: LEGACY_PREFACE_ON_SITE } }).info.prefaceText, PREFACE_ON_SITE);
});
