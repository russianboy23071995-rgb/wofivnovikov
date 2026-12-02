import { test } from "node:test";
import { strict as assert } from "node:assert";
import { roomArea } from "./area";

const buero = {
  rawArea: 16.96, factor: "100 %" as const,
  calculationLines: ["4,39 m x 3,4 m", "2,79 m x 0,73 m", "Abzüge und Dachschrägen:", "- 0,7808 m x 3,4 m", "- 3,6092 m x 1,0673 m"],
};

test("R-012: Abzüge zu 100 % werden voll abgezogen", () => {
  assert.equal(roomArea({ ...buero, deductionFactors: { 3: "100 %", 4: "100 %" } }), 10.46);
});
test("Abzug zu 0 % bleibt unberücksichtigt", () => {
  assert.equal(roomArea({ ...buero, deductionFactors: { 3: "0 %", 4: "0 %" } }), 16.96);
});
test("Rätsel-Beispiel: 100 %, 75 %, 95 %", () => {
  const r = { rawArea: 1, factor: "100 %" as const, calculationLines: ["1 x 1", "Abzüge:", "- 1 x 0,5", "- 0,5 x 0,5", "- 0,5 x 0,5"],
    deductionFactors: { 2: "100 %", 3: "75 %", 4: "95 %" } as never };
  assert.equal(roomArea(r), 0.08); // 0,0750 gerundet
});
test("Archicad-Format mit Ergebnis nach =", () => {
  assert.equal(roomArea({ rawArea: 0, factor: "100 %", calculationLines: ["1: 0,9850 * 1,4016 = 1,3806"] }), 1.38);
});
