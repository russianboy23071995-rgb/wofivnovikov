import { test } from "node:test";
import { strict as assert } from "node:assert";
import { negligibleParts, roomArea, roomFactor, lineValue, roundCommercial, roundMeasure } from "./area";
import { formatMeasure, toCalcLines } from "./format";

const buero = {
  rawArea: 16.96, factor: "100 %" as const,
  calculationLines: ["4,39 m x 3,4 m", "2,79 m x 0,73 m", "Abzüge und Dachschrägen:", "- 0,7808 m x 3,4 m", "- 3,6092 m x 1,0673 m"],
};

test("Kaufmännisch runden: ab 5 aufrunden", () => {
  assert.equal(roundCommercial(0.785), 0.79);
  assert.equal(roundCommercial(1.0673), 1.07);
  assert.equal(roundCommercial(0.7849), 0.78);
});
test("Maße werden vor der Multiplikation auf 2 Stellen gerundet", () => {
  // 0,78 × 3,40 = 2,652 (statt 0,7808 × 3,4 = 2,6547)
  assert.equal(lineValue("- 0,7808 m x 3,4 m"), 0.78 * 3.4);
});
test("Dreieck: a × b / 2", () => {
  assert.equal(lineValue("0,985 m x 1,4016 m / 2"), (0.99 * 1.4) / 2);
});
test("Archicad-Ergebnis nach = wird ignoriert, selbst gerechnet", () => {
  assert.equal(roomArea({ rawArea: 0, factor: "100 %", calculationLines: ["1: 0,9850 * 1,4016 = 1,3806"] }), 1.39);
});
test("R-012: Abzüge zu 100 % mit gerundeten Maßen", () => {
  // 14,926 + 2,0367 − 2,652 − 3,8627 = 10,4480
  assert.equal(roomArea({ ...buero, deductionFactors: { 3: "100 %", 4: "100 %" } }), 10.45);
});
test("Abzug zu 0 % bleibt unberücksichtigt", () => {
  assert.equal(roomArea({ ...buero, deductionFactors: { 3: "0 %", 4: "0 %" } }), 16.96);
});
test("Raumfaktor wird nicht eingerechnet (nur Information)", () => {
  assert.equal(roomArea({ ...buero, factor: "50 %" as never, deductionFactors: { 3: "0 %", 4: "0 %" } }), 16.96);
});
test("Rätsel-Beispiel: 100 %, 75 %, 95 %", () => {
  const r = { rawArea: 1, factor: "100 %" as const, calculationLines: ["1 x 1", "Abzüge:", "- 1 x 0,5", "- 0,5 x 0,5", "- 0,5 x 0,5"],
    deductionFactors: { 2: "100 %", 3: "75 %", 4: "95 %" } as never };
  assert.equal(roomArea(r), 0.08);
});
test("Terrasse: Grundfläche × Faktor, Abzüge entfallen", () => {
  assert.equal(roomArea({ ...buero, factor: "50 %" as never, terrace: true, deductionFactors: { 3: "100 %", 4: "100 %" } }), 8.48);
});

test("Trapez mit Klammern: (2,50 + 3,10) / 2 × 4,00 = 11,20", () => {
  assert.equal(lineValue("(2,5 m + 3,1 m) / 2 x 4 m"), 11.2);
});
test("Teiler mitten in der Formel: 2,50 × 4,00 / 2 × 3 = 15,00", () => {
  assert.equal(lineValue("2,5 m x 4 m / 2 x 3"), 15);
});
test("Punkt als Dezimaltrenner und Tausenderpunkt", () => {
  assert.equal(roundCommercial(lineValue("4.39 m x 3.4 m")!), 14.93);
  assert.equal(lineValue("1.234,5 m x 1 m"), 1234.5);
});
test("Einheit m² / m2 wird nicht als Maßzahl gelesen", () => {
  assert.equal(lineValue("3,4 m2 x 2"), 6.8);
  assert.equal(lineValue("3,4 m² x 2"), 6.8);
});
test("Negative Teilfläche in den Grundflächen wird abgezogen", () => {
  assert.equal(roomArea({ rawArea: 0, calculationLines: ["4 m x 3 m", "- 1 m x 1 m / 2"] }), 11.5);
});
test("Nur Abzüge lesbar: Archicad-Fläche bleibt Grundlage", () => {
  assert.equal(roomArea({ rawArea: 12, calculationLines: ["ohne Maß", "Abzüge:", "- 1 m x 1 m"], deductionFactors: { 2: "100 %" } as never }), 11);
});
test("Rundungsgrenze: 1,005 → 1,01 und 2,675 → 2,68 (Gleitkomma-sicher)", () => {
  assert.equal(roundCommercial(1.005), 1.01);
  assert.equal(roundCommercial(2.675), 2.68);
  assert.equal(roundCommercial(10.445), 10.45);
});
test("Beispiel Dachgeschoss: Dreieck, Trapez, Schornstein, 1–2-m-Zone 50 %", () => {
  // Grundflächen: 5,26 × 4,13 = 21,7238 · 3,055→3,06 × 2,40 / 2 = 3,672 · (1,20 + 2,00) / 2 × 1,50 = 2,40  → 27,7958
  // Abzüge: Schornstein 0,50 × 0,50 × 100 % = 0,25 · Zone 5,26 × 0,845→0,85 = 4,471 × 50 % = 2,2355  → 2,4855
  // 27,7958 − 2,4855 = 25,3103 → 25,31
  const room = {
    rawArea: 0,
    calculationLines: [
      "5,2649 m x 4,1290 m",
      "+ 3,055 m x 2,4 m / 2",
      "+ (1,2 m + 2 m) / 2 x 1,5 m",
      "Abzüge und Dachschrägen:",
      "- 0,5 m x 0,5 m",
      "- 5,2649 m x 0,845 m",
    ],
    deductionFactors: { 4: "100 %", 5: "50 %" } as never,
  };
  assert.equal(roomArea(room), 25.31);
});

test("Raumfaktor mit Haken „Ändern“: Grundfläche × Faktor, Abzüge bleiben", () => {
  const room = {
    rawArea: 0,
    calculationLines: ["4,00 m x 2,00 m", "+ 2,00 m x 1,00 m", "Abzüge und Dachschrägen:", "- 1,00 m x 1,00 m"],
    deductionFactors: { 3: "100 %" as const },
  };
  assert.equal(roomArea(room), 9);
  // ohne Haken zählt ein gesetzter Faktor nicht
  assert.equal(roomArea({ ...room, factor: "50 %" }), 9);
  assert.equal(roomArea({ ...room, factor: "50 %", factorChanged: true }), 4);
  assert.equal(roomArea({ ...room, factor: "25 %", factorChanged: true }), 1.5);
});

test("Raumfaktor wirkt nur bei Terrassen oder mit Haken „Ändern“, sonst 100 %", () => {
  assert.equal(roomFactor({ terrace: false, factor: "50 %" }), "100 %");
  assert.equal(roomFactor({ factor: "50 %" }), "100 %");
  assert.equal(roomFactor({ terrace: true, factor: "50 %" }), "50 %");
  assert.equal(roomFactor({ factorChanged: true, factor: "25 %" }), "25 %");
});

test("Teilflächen unter 0,01 m² zählen nicht und werden nicht aufgeführt", () => {
  const room = {
    rawArea: 0,
    measureDigits: 3 as const,
    calculationLines: ["0,005 m x 1,5 m", "+ 4,00 m x 2,00 m", "+ 0,09 m x 0,1 m", "+ 0,1 m x 0,1 m"],
    deductionFactors: {},
  };
  assert.deepEqual([...negligibleParts(room)], [0, 2]);
  assert.equal(roomArea(room), 8.01);
  const shown = toCalcLines(room.calculationLines, 3, negligibleParts(room));
  assert.deepEqual(
    shown.filter((l) => !l.section).map((l) => [l.prefix, l.body]),
    [
      ["", "4,00 m x 2,00 m"],
      ["+", "0,10 m x 0,10 m"],
    ],
  );
});

test("CAD-Maße auf halbe Zentimeter: dritte Stelle nur 5 oder nichts", () => {
  assert.equal(roundMeasure(3.469, 3), 3.47);
  assert.equal(roundMeasure(3.467, 3), 3.465);
  assert.equal(roundMeasure(3.4625, 3), 3.465);
  assert.equal(roundMeasure(4.381, 3), 4.38);
  assert.equal(roundMeasure(4.385, 3), 4.385);
  assert.equal(roundMeasure(3.469, "mm"), 3.469);
  assert.equal(lineValue("3,469 m x 2,001 m", 3), 6.94);
  assert.equal(formatMeasure(3.467, 3), "3,465");
  assert.equal(formatMeasure(3.469, 3), "3,47");
  for (let mm = 0; mm < 1000; mm++) {
    const text = formatMeasure(2 + mm / 1000, 3);
    assert.ok(/,\d\d5?$/.test(text), text);
  }
});
