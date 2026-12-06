import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { buildRoomCard, calcSegments, exportDeductionName, isOvermeasured, kindFromName, letterFor } from "./room-card";
import { readWoflvJson } from "./cad-import";
import { newRoom } from "./merge";
import { emptyProject } from "./project";

const fixture = readFileSync(
  new URL("./fixtures/musterberechnung.woflv.json", import.meta.url),
  "utf8",
);
const rooms = readWoflvJson(fixture, emptyProject().floors).rooms.map((r, i) =>
  newRoom(r, i, "floor-0"),
);
const r2 = (v: number) => Math.round(v * 100) / 100;

test("Buchstaben A … Z, dann AA", () => {
  assert.equal(letterFor(0), "A");
  assert.equal(letterFor(25), "Z");
  assert.equal(letterFor(26), "AA");
});

test("Art aus der Bezeichnung (Excel-Räume)", () => {
  assert.equal(kindFromName("Schornstein"), "chimney");
  assert.equal(kindFromName("1-2 m Höhe"), "height_1_2");
  assert.equal(kindFromName("kleiner 1 m Höhe"), "height_below_1");
  assert.equal(kindFromName("Fensternische"), "niche");
  assert.equal(kindFromName("Vormauerung WC"), "lining");
  assert.equal(kindFromName(undefined), "other");
});

test("Rechenweg: ×-Zeichen und halber Zentimeter hochgestellt", () => {
  assert.deepEqual(calcSegments("4,385 m x 3,40 m"), [
    { text: "4,38", sup: "5" },
    { text: " m × 3,40 m" },
  ]);
  assert.deepEqual(calcSegments("1,20 m x 4,10 m / 2"), [{ text: "1,20 m × 4,10 m / 2" }]);
});

test("R-004 wie im Entwurf", () => {
  const card = buildRoomCard(rooms[3]!);
  assert.deepEqual(
    card.parts.map((p) => [p.key, p.name, p.calc, r2(p.area), p.factor]),
    [
      ["1", "Teilfläche", "4,385 m x 3,40 m", 14.91, "100 %"],
      ["2", "Teilfläche", "2,10 m x 1,90 m", 3.99, "100 %"],
    ],
  );
  assert.deepEqual(
    card.deductions.map((d) => [
      d.letter,
      d.kind,
      d.name,
      d.calc,
      r2(d.area),
      d.factor,
      r2(d.deducted),
    ]),
    [
      ["A", "chimney", "Schornstein", "0,50 m x 0,45 m", 0.23, "100 %", 0.23],
      ["B", "height_1_2", "Lichte Raumhöhe 1\u2060–\u20602\u00a0m", "4,385 m x 0,80 m", 3.51, "50 %", 1.75],
      ["C", "height_below_1", "Lichte Raumhöhe unter\u00a01\u00a0m", "C₁ + C₂", 1.75, "100 %", 1.75],
    ],
  );
  assert.deepEqual(
    card.deductions[2]!.pieces.map((p) => [p.sub, p.calc, r2(p.area)]),
    [
      ["1", "1,20 m x 0,45 m", 0.54],
      ["2", "2,685 m x 0,45 m", 1.21],
    ],
  );
  assert.equal(card.net, 18.9);
  assert.equal(card.deductionSum, 3.73);
  assert.equal(card.result, 15.17);
});

test("Dreieck und Raum ohne Abzüge (R-002)", () => {
  const card = buildRoomCard(rooms[1]!);
  assert.deepEqual(
    card.parts.map((p) => p.name),
    ["Teilfläche", "Dreieck"],
  );
  assert.equal(card.deductions.length, 0);
  assert.equal(card.result, 23.78);
});

test("Excel-Raum: jede Abzugszeile ein Buchstabe, Faktor je Teilfläche", () => {
  const card = buildRoomCard({
    ...rooms[0]!,
    cad: undefined,
    measureDigits: undefined,
    calculationLines: [
      "4,00 m x 2,00 m",
      "+ 2,00 m x 1,00 m / 2",
      "Abzüge und Dachschrägen:",
      "- 1,00 m x 1,00 m",
      "- 2,00 m x 0,50 m",
    ],
    deductionNames: { 3: "Schornstein", 4: "1-2 m Höhe" },
    deductionFactors: { 3: "100 %", 4: "50 %" },
    factor: "50 %",
    factorChanged: true,
  } as never);
  assert.deepEqual(
    card.parts.map((p) => [p.name, p.factor, p.value]),
    [
      ["Teilfläche", "50 %", 4],
      ["Dreieck", "50 %", 0.5],
    ],
  );
  assert.deepEqual(
    card.deductions.map((d) => [d.letter, d.kind, d.deducted]),
    [
      ["A", "chimney", 1],
      ["B", "height_1_2", 0.5],
    ],
  );
  assert.equal(card.net, 4.5);
  assert.equal(card.result, 3);
});

test("Terrasse: Grundfläche × Raumfaktor, keine Abzüge", () => {
  const card = buildRoomCard({ ...rooms[1]!, terrace: true, factor: "25 %" });
  assert.equal(card.terraceFactor, "25 %");
  assert.equal(card.deductions.length, 0);
  assert.equal(card.net, 23.78);
  assert.equal(card.result, 5.95);
});

test("Export: Höhenbereiche als lichte Raumhöhe, Vormauerung mit Vorbauwand", () => {
  assert.equal(exportDeductionName("1-2 m Höhe"), "Lichte Raumhöhe 1\u2060–\u20602\u00a0m");
  assert.equal(exportDeductionName("kleiner 1 m Höhe"), "Lichte Raumhöhe unter\u00a01\u00a0m");
  assert.equal(exportDeductionName("lichte Höhe 1-2 m Gaube"), "lichte Höhe 1-2 m Gaube");
  assert.equal(exportDeductionName("Vormauerung"), "Vormauerung / Vorbauwand");
  assert.equal(exportDeductionName("Schornstein"), "Schornstein");
});

test("Schornstein ≤ 0,10 m² wird übermessen (§ 3 Abs. 3 Nr. 1 WoFlV)", () => {
  assert.equal(isOvermeasured("chimney", 0.1), true);
  assert.equal(isOvermeasured("chimney", 0.1001), false);
  assert.equal(isOvermeasured("lining", 0.08), true);
  assert.equal(isOvermeasured("height_1_2", 0.05), false);
  // Import: CAD liefert 100 %, die App setzt 0 % und zeigt „übermessen“
  const doc = JSON.parse(fixture);
  const ded = doc.rooms[3].deductions[0];
  ded.area = 0.09;
  ded.deducted = 0.09;
  ded.pieces = [{ index: 1, shape: "rect", a: 0.3, b: 0.3, area: 0.09, polygon: ded.pieces[0].polygon }];
  doc.rooms[3].result = 15.3;
  const parsed = readWoflvJson(JSON.stringify(doc), emptyProject().floors);
  const room = newRoom(parsed.rooms[3]!, 0, "floor-0");
  assert.equal(room.deductionFactors?.[3], "0 %");
  const card = buildRoomCard(room);
  assert.deepEqual(
    [card.deductions[0]!.factor, card.deductions[0]!.deducted, card.deductions[0]!.overmeasured],
    ["übermessen", 0, true],
  );
  // CAD hat abgezogen, App nicht: Abweichung wird gemeldet
  assert.equal(parsed.deviations.length, 1);
});
