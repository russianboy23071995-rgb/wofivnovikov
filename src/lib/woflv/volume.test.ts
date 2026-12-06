import assert from "node:assert/strict";
import { test } from "node:test";
import { computeRoof, computeVolume, defaultVolume } from "./volume";
import { normalizeProject } from "./project";
import type { VolumeCalc } from "./types";

const birken: VolumeCalc = {
  enabled: true,
  storeys: [
    {
      id: "kg",
      name: "Kellergeschoss",
      clearHeight: 2.02,
      slab: 0.3,
      parts: [
        { id: "1", name: "Teil 1", a: 8.755, b: 8.075 },
        { id: "2", name: "Teil 2", a: 7.625, b: 9.35 },
      ],
    },
    {
      id: "eg",
      name: "Erdgeschoss",
      clearHeight: 2.5,
      slab: 0.3,
      parts: [
        { id: "1", name: "Teil 1", a: 8.64, b: 8.57 },
        { id: "2", name: "Teil 2", a: 7.96, b: 9.83 },
      ],
    },
  ],
  roof: {
    kind: "hip",
    length: 17,
    width: 9.4,
    pitch: 50,
    ridge: 11.27,
    ridgeHeight: null,
    kneeWall: 0,
    developed: false,
  },
};

test("An den Birken 1A: umbauter Raum wie im Einzel-PDF", () => {
  const r = computeVolume(birken);
  assert.deepEqual(
    r.storeys.map((s) => [s.area, s.height, s.volume]),
    [
      [141.99, 2.32, 329.42],
      [152.29, 2.8, 426.41],
    ],
  );
  assert.equal(r.roof!.height, 5.6);
  assert.equal(r.roof!.volume, 397.17);
  assert.equal(r.roof!.counted, 132.39);
  assert.equal(r.total, 888.22);
  assert.ok(Math.abs(r.roof!.hipPitch! - 62.9) < 0.1);
  assert.deepEqual(r.problems, []);
});

test("Dach: Satteldach, Kniestock, Firsthöhe von Hand, ausgebaut", () => {
  const gable = computeRoof({
    kind: "gable",
    length: 10,
    width: 8,
    pitch: 45,
    ridgeHeight: null,
    kneeWall: 0,
    developed: false,
  })!;
  assert.equal(gable.height, 4);
  assert.equal(gable.volume, 160);
  assert.equal(gable.counted, 53.33);
  const full = computeRoof({
    kind: "gable",
    length: 10,
    width: 8,
    pitch: 0,
    ridgeHeight: 3,
    kneeWall: 0.5,
    developed: true,
  })!;
  assert.equal(full.height, 3);
  assert.equal(full.heightFromPitch, false);
  assert.deepEqual(
    full.lines.map((l) => l.value),
    [120, 40],
  );
  assert.equal(full.counted, 160);
});

test("Fehlende Angaben werden gemeldet statt gerechnet", () => {
  const r = computeVolume({
    ...defaultVolume(["Erdgeschoss"]),
    roof: { kind: "hip", length: 10, width: 8, pitch: 40, ridge: 12, developed: false },
  });
  assert.equal(r.total, 0);
  assert.ok(r.problems.some((p) => p.includes("keine Grundfläche")));
  assert.ok(r.problems.some((p) => p.includes("Firstlänge muss kleiner")));
});

test("Umbauter Raum bleibt beim Laden erhalten", () => {
  const p = normalizeProject({ info: { objectName: "x" }, rooms: [], volume: birken });
  assert.equal(p.volume?.storeys.length, 2);
});

test("Walmdach: Firsthöhe aus Firstlänge und Walmneigung (An den Birken 1A, 26° / 45°)", () => {
  const r = computeVolume({ ...birken, roof: { ...birken.roof, pitch: 26, hipPitch: 45 } });
  const roof = r.roof!;
  assert.equal(roof.heightSource, "hip");
  assert.equal(roof.height, 2.87);
  assert.deepEqual(
    roof.lines.map((l) => l.value),
    [152.02, 51.52],
  );
  assert.equal(roof.volume, 203.54);
  assert.equal(roof.counted, 67.85);
  assert.equal(r.total, 823.68);
  assert.ok(Math.abs(roof.longPitch! - 31.4) < 0.1);
  assert.equal(roof.warnings.length, 1, "26° gemessen passt nicht zu 31,4° – Hinweis");
  assert.deepEqual(r.problems, []);
});
