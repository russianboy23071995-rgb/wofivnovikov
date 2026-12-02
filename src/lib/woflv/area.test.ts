import { test } from "node:test";
import { strict as assert } from "node:assert";
import { roomArea, lineValue, roundCommercial } from "./area";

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
