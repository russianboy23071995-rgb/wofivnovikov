/** Abnahme Korrekturauftrag 22.12.2026: Außenflächen, leere Abzüge, Abzug unter 1 m, Sketch-Kürzel. */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { emptyDeductionLines, roomArea } from "./area";
import { readWoflvJson } from "./cad-import";
import { effectiveDeductionFactor } from "./deduction-kind";
import { newRoom } from "./merge";
import {
  outdoorFactorIssue,
  outdoorKindOf,
  outdoorNote,
  outdoorLabel,
  suggestOutdoorKind,
} from "./outdoor";
import { emptyProject } from "./project";
import { buildRoomCard, visibleCad } from "./room-card";
import { buildSketch } from "./sketch";
import type { CadRoomGeometry, RoomItem } from "./types";

const room = (p: Partial<RoomItem>): RoomItem => ({
  id: "r",
  number: "R-001",
  name: "Raum",
  rawArea: 0,
  calculationLines: [],
  floorId: "f",
  areaKind: "living",
  factor: "100 %",
  deductionFactor: "100 %",
  ...p,
});

const outdoor = (name: string, line: string, extra: Partial<RoomItem> = {}) =>
  room({ name, calculationLines: [line], terrace: true, factor: "25 %", ...extra });

test("Flächenart: Vorschlag aus dem Namen, sonst Terrasse", () => {
  assert.equal(suggestOutdoorKind("Loggia"), "Loggia");
  assert.equal(suggestOutdoorKind("Freisitz Süd"), "Freisitz");
  assert.equal(suggestOutdoorKind("Balkon / Loggia"), "Balkon");
  assert.equal(suggestOutdoorKind("Dachgarten"), "Dachgarten");
  assert.equal(suggestOutdoorKind("Außen 1"), "Terrasse");
  // gewählte Flächenart ist unabhängig vom Namen
  assert.equal(outdoorKindOf({ name: "Terrasse", outdoorKind: "Loggia" }), "Loggia");
});

test("Abnahme: Loggia 5,01 m², Freisitz 5,76 m², Terrasse 32,94 m²", () => {
  const cases: [string, string, string, number][] = [
    ["Loggia", "1,67 m x 3,00 m", "Loggia: angerechnet zu 25 %", 1.25],
    ["Freisitz", "2,40 m x 2,40 m", "Freisitz: angerechnet zu 25 %", 1.44],
    ["Terrasse", "5,40 m x 6,10 m", "Terrasse: angerechnet zu 25 %", 8.24],
  ];
  for (const [name, line, text, result] of cases) {
    const r = outdoor(name, line);
    const card = buildRoomCard(r);
    assert.equal(outdoorLabel(card.outdoorKind!, card.terraceFactor!), text);
    assert.equal(card.result, result);
    assert.equal(roomArea(r), result);
  }
});

test("Außenfläche: über 25 % nur mit Begründung, über 50 % gesperrt", () => {
  assert.equal(outdoorFactorIssue("25 %", undefined), null);
  assert.equal(outdoorFactorIssue("50 %", ""), "reason");
  assert.equal(outdoorFactorIssue("50 %", "Hochwertig nutzbar, überdacht"), null);
  assert.equal(outdoorFactorIssue("75 %", "egal"), "blocked");
  assert.equal(outdoorFactorIssue("0 %", undefined), null);
  const card = buildRoomCard(
    outdoor("Loggia", "2,00 m x 2,00 m", { factor: "50 %", outdoorFactorReason: " überdacht " }),
  );
  assert.equal(
    card.outdoorNote,
    "Abweichende Anrechnung nach § 4 Nr. 4 WoFlV (Regelfall 25 %): überdacht.",
  );
  // Regelfall 25 %: kein Vermerk, auch wenn ein Text eingetragen ist
  const regular = buildRoomCard(
    outdoor("Loggia", "2,00 m x 2,00 m", { outdoorFactorReason: "überdacht" }),
  );
  assert.equal(regular.outdoorNote, undefined);
  assert.equal(
    outdoorNote("50 %", "Südlage, unverbaubarer Blick ins Grüne!"),
    "Abweichende Anrechnung nach § 4 Nr. 4 WoFlV (Regelfall 25 %): Südlage, unverbaubarer Blick ins Grüne!",
  );
});

test("Abnahme: Testraum 4 × 5 m mit Flächen unter 1 m und 1–2 m ergibt 12,50 m², auch mit 0 % in der Zeile", () => {
  const lines = [
    "4,00 m x 5,00 m",
    "Abzüge und Dachschrägen:",
    "- 1,00 m x 5,00 m",
    "- 1,00 m x 5,00 m",
  ];
  const names = { 2: "kleiner 1 m Höhe", 3: "1-2 m Höhe" };
  const correct = room({
    calculationLines: lines,
    deductionNames: names,
    deductionFactors: { 2: "100 %", 3: "50 %" },
  });
  const wrong = room({
    calculationLines: lines,
    deductionNames: names,
    deductionFactors: { 2: "0 %", 3: "50 %" },
  });
  assert.equal(roomArea(correct), 12.5);
  assert.equal(roomArea(wrong), 12.5);
  assert.equal(effectiveDeductionFactor(wrong, 2), "100 %");
  const card = buildRoomCard(wrong);
  assert.deepEqual(
    card.deductions.map((d) => [d.letter, d.factor, d.deducted]),
    [
      ["A", "100 %", 5],
      ["B", "50 %", 2.5],
    ],
  );
});

test("Leere Abzugszeilen (ein Maß 0) werden erkannt, kleine echte Flächen bleiben", () => {
  const r = room({
    calculationLines: [
      "4,00 m x 5,00 m",
      "Abzüge und Dachschrägen:",
      "- 0,00 m x 0,00 m / 2",
      "- 0,01 m x 0,02 m",
      "- 1,20 m x 0,00 m",
    ],
  });
  assert.deepEqual([...emptyDeductionLines(r)], [2, 4]);
  const card = buildRoomCard(r);
  assert.deepEqual(
    card.deductions.map((d) => [d.letter, d.calc]),
    [["A", "0,01 m x 0,02 m"]],
  );
});

test("Excel-Raum nur mit leeren Abzügen: Abzüge entfallen", () => {
  const r = room({
    calculationLines: ["3,00 m x 3,00 m", "Abzüge und Dachschrägen:", "- 0,00 m x 0,00 m"],
  });
  const card = buildRoomCard(r);
  assert.equal(card.deductions.length, 0);
  assert.equal(card.result, 9);
});

/** CAD-Raum mit Abzug A (1 echtes + 3 leere Teile) und C (zwei Teile, mittleres leer). */
function cadRoom(): RoomItem {
  const outline: [number, number][] = [
    [0, 0],
    [4, 0],
    [4, 5],
    [0, 5],
  ];
  const lines = [
    "4,00 m x 5,00 m",
    "Abzüge und Dachschrägen:",
    "- 0,50 m x 0,45 m", // 2 A1 echt
    "- 0,00 m x 0,00 m / 2", // 3 A2 leer
    "- 0,00 m x 0,00 m / 2", // 4 A3 leer
    "- 0,00 m x 1,00 m", // 5 A4 leer
    "- 0,00 m x 0,00 m", // 6 B1 leer → B entfällt
    "- 1,00 m x 0,40 m", // 7 C1 echt
    "- 0,00 m x 0,00 m", // 8 C2 leer
    "- 1,00 m x 0,30 m", // 9 C3 echt
  ];
  const rect = (x: number, y: number, w: number, h: number): [number, number][] => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const piece = (
    index: number,
    line: number,
    a: number,
    b: number,
    poly: [number, number][] | null,
  ) => ({
    index,
    shape: "rect" as const,
    a,
    b,
    polygon: poly,
    line,
  });
  const cad: CadRoomGeometry = {
    sourceId: "x",
    frameAngleDeg: 0,
    outline,
    parts: [{ index: 1, shape: "rect", a: 4, b: 5, polygon: outline, line: 0 }],
    deductions: [
      {
        letter: "A",
        kind: "chimney",
        label: "Schornstein",
        percent: 100,
        pieces: [
          piece(1, 2, 0.5, 0.45, rect(3.5, 4.55, 0.5, 0.45)),
          piece(2, 3, 0, 0, null),
          piece(3, 4, 0, 0, null),
          piece(4, 5, 0, 1, null),
        ],
      },
      {
        letter: "B",
        kind: "niche",
        label: "Nische",
        percent: 100,
        pieces: [piece(1, 6, 0, 0, null)],
      },
      {
        letter: "C",
        kind: "height_below_1",
        label: "Höhe unter 1 m",
        percent: 100,
        pieces: [
          piece(1, 7, 1, 0.4, rect(0, 0, 1, 0.4)),
          piece(2, 8, 0, 0, null),
          piece(3, 9, 1, 0.3, rect(1, 0, 1, 0.3)),
        ],
      },
    ],
    cadResult: 19.075,
    notes: [],
  };
  const deductionFactors = Object.fromEntries(
    [2, 3, 4, 5, 6, 7, 8, 9].map((l) => [l, "100 %"]),
  ) as NonNullable<RoomItem["deductionFactors"]>;
  return room({ calculationLines: lines, cad, deductionFactors, measureDigits: 2 });
}

test("Abnahme: Abzug mit einer echten und drei leeren Teilflächen wird eine Zeile ohne „je Teil“", () => {
  const card = buildRoomCard(cadRoom());
  const a = card.deductions[0]!;
  assert.equal(a.letter, "A");
  assert.equal(a.calc, "0,50 m x 0,45 m");
  assert.equal(a.pieces.length, 0);
  assert.equal(a.factor, "100 %");
});

test("Filtern vor dem Nummerieren: B entfällt, C wird B mit B₁ + B₂", () => {
  const card = buildRoomCard(cadRoom());
  assert.deepEqual(
    card.deductions.map((d) => [d.letter, d.calc, d.pieces.map((p) => p.label + p.sub)]),
    [
      ["A", "0,50 m x 0,45 m", []],
      ["B", "B₁ + B₂", ["B1", "B2"]],
    ],
  );
  // Ergebnis unverändert: 20 − 0,225 − 0,40 − 0,30
  assert.equal(card.result, 19.08);
  assert.equal(roomArea(cadRoom()), 19.08);
});

test("Skizze: keine Kürzel leerer Abzüge, Indizes lückenlos", () => {
  const sketch = buildSketch(visibleCad(cadRoom())!)!;
  const labels = sketch.deductions.flatMap((d) =>
    d.pieces.map((p) => p.label.text + (p.label.sub ?? "")),
  );
  assert.deepEqual(labels, ["A", "B1", "B2"]);
});

test("Bestehende Musterberechnung: Gesamtsumme unverändert", () => {
  const fixture = readFileSync(
    new URL("./fixtures/musterberechnung.woflv.json", import.meta.url),
    "utf8",
  );
  const rooms = readWoflvJson(fixture, emptyProject().floors).rooms.map((r, i) =>
    newRoom(r, i, "floor-0"),
  );
  const total = rooms.reduce((s, r) => s + roomArea(r), 0);
  const cardTotal = rooms.reduce((s, r) => s + buildRoomCard(r).result, 0);
  assert.equal(Math.round(total * 100), Math.round(cardTotal * 100));
});

test("Korrekturauftrag 2: Abschnitt 4 der Vorbemerkungen mit Rundungshinweis", async () => {
  const { updatePreface } = await import("./project");
  const { PREFACE_FROM_PLANS, PREFACE_ON_SITE } = await import("./defaults");
  const sentence =
    "Alle Flächenangaben sind kaufmännisch auf zwei Nachkommastellen gerundet (z. B. 10,445 m² → 10,45 m²). Innerhalb eines Raumes wird mit ungerundeten Werten gerechnet. Beim Nachrechnen mit den gerundeten Einzelwerten sind daher Abweichungen von 0,01 m² möglich.";
  for (const text of [PREFACE_ON_SITE, PREFACE_FROM_PLANS]) {
    assert.ok(text.includes(sentence));
    assert.equal(updatePreface(text), text);
  }
  // gespeicherter Stand vor dem 22.12.2026, sonst bearbeitet: nur der Rundungssatz wird ergänzt
  const stored =
    "4. Messgenauigkeit und Toleranzen\nEigener Text.\nAlle Flächenangaben sind kaufmännisch auf zwei Nachkommastellen gerundet (z. B. 10,445 m² → 10,45 m²).\n\n5. Zweck";
  assert.equal(
    updatePreface(stored),
    `4. Messgenauigkeit und Toleranzen\nEigener Text.\n${sentence}\n\n5. Zweck`,
  );
});
