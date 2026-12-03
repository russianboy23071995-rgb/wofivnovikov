import { test } from "node:test";
import { strict as assert } from "node:assert";
import { toCalcLines } from "./format";

const lines = [
  "4,39 m x 3,4 m",
  "+ 2,79 m x 0,73 m",
  "Abzüge und Dachschrägen:",
  "- 0,78 m x 3,4 m",
];

test("Rechenweg beginnt mit dem Titel Nettoraumfläche ohne Abzüge", () => {
  const out = toCalcLines(lines);
  assert.equal(out[0]?.body, "Nettoraumfläche ohne Abzüge");
  assert.equal(out[0]?.section, true);
  assert.equal(out[0]?.base, true);
});

test("Abzugszeilen behalten ihren sourceIndex trotz vorgestelltem Titel", () => {
  const ded = toCalcLines(lines).filter((l) => l.deduction && !l.section);
  assert.equal(ded.length, 1);
  assert.equal(ded[0]?.sourceIndex, 3);
  assert.equal(ded[0]?.prefix, "-");
});

test("Grundflächenzeilen bleiben unverändert", () => {
  const base = toCalcLines(lines).filter((l) => !l.deduction && !l.section);
  assert.deepEqual(
    base.map((l) => `${l.prefix}${l.body}`),
    ["4,39 m x 3,40 m", "+2,79 m x 0,73 m"],
  );
});

test("Abzugsabschnitt heißt Abzüge nach WoFlV", () => {
  const section = toCalcLines(lines).find((l) => l.section && !l.base);
  assert.equal(section?.body, "Abzüge nach WoFlV:");
});

test("Ohne Rechenwege kein Titel", () => {
  assert.deepEqual(toCalcLines([]), []);
  assert.deepEqual(toCalcLines(["   ", ""]), []);
});

test("Anzeige: ganzzahliger Teiler bleibt „/ 2“, Maße mit zwei Stellen", () => {
  const out = toCalcLines(["0,985 m x 1,4016 m / 2", "+ 4.39 m x 3.4 m", "+ (1,2 m + 2 m) / 2 x 1,5 m"]);
  assert.deepEqual(
    out.filter((l) => !l.section).map((l) => `${l.prefix}${l.body}`),
    ["0,99 m x 1,40 m / 2", "+4,39 m x 3,40 m", "+(1,20 m + 2,00 m) / 2 x 1,50 m"],
  );
});
