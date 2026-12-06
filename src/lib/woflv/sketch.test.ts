import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { buildSketch, measureParts } from "./sketch";
import { readWoflvJson } from "./cad-import";
import { emptyProject } from "./project";

const fixture = readFileSync(
  new URL("./fixtures/musterberechnung.woflv.json", import.meta.url),
  "utf8",
);
const rooms = readWoflvJson(fixture, emptyProject().floors).rooms;
const sketch = (i: number) => buildSketch(rooms[i]!.cad!)!;
const dimTexts = (i: number) =>
  sketch(i).dimensions.map(
    (d) => `${d.side}:${d.texts.map((t) => t.whole + (t.sup ?? "")).join("+")}`,
  );

test("Maße: halber Zentimeter hochgestellt", () => {
  assert.deepEqual(measureParts(4.385), { whole: "4,38", sup: "5" });
  assert.deepEqual(measureParts(3.4), { whole: "3,40" });
  assert.deepEqual(measureParts(2.685), { whole: "2,68", sup: "5" });
});

test("Kettenbemaßung wie im Entwurf", () => {
  assert.deepEqual([...dimTexts(0)].sort(), [
    "bottom:1,49",
    "left:2,05+3,88",
    "right:3,88",
    "top:4,60",
  ]);
  assert.deepEqual([...dimTexts(1)].sort(), ["bottom:5,20+1,20", "left:4,10", "top:5,20"]);
  assert.deepEqual([...dimTexts(3)].sort(), [
    "bottom:2,10",
    "left:1,90+3,40",
    "right:3,40",
    "top:4,385",
  ]);
});

test("Rechteck: gegenüberliegende Seiten nur einmal bemaßt", () => {
  assert.deepEqual([...dimTexts(2)].sort(), ["left:6,00", "top:3,00"]);
  assert.deepEqual([...dimTexts(4)].sort(), ["left:2,10", "top:2,40"]);
});

test("Abzüge: Buchstaben, Teilstücke und Arten", () => {
  const s = sketch(3);
  assert.deepEqual(
    s.deductions.map((d) => d.pieces.map((p) => p.label.text + (p.label.sub ?? "")).join(",")),
    ["A", "B", "C1,C2"],
  );
  assert.deepEqual(s.kinds, ["chimney", "height_1_2", "height_below_1"]);
  assert.equal(s.parts.length, 2);
});

test("Kleiner Abzug: Buchstabe neben dem Stück, zur Raummitte hin", () => {
  const s = sketch(4); // Vormauerung 0,20 m breit an der linken Wand
  const piece = s.deductions[0]!.pieces[0]!;
  const xs = piece.points.split(" ").map((p) => Number(p.split(",")[0]));
  assert.ok(piece.label.x > Math.max(...xs), "Buchstabe rechts neben der Vormauerung");
});

test("Alles liegt im Zeichenbereich", () => {
  rooms.forEach((_, i) => {
    const s = sketch(i);
    s.dimensions.forEach((d) =>
      d.texts.forEach((t) => {
        assert.ok(t.x > 0 && t.x < s.width && t.y > 0 && t.y < s.height, `${rooms[i]!.number}`);
      }),
    );
  });
});

test("Ohne Umriss keine Skizze", () => {
  assert.equal(
    buildSketch({
      sourceId: "x",
      frameAngleDeg: 0,
      outline: [],
      parts: [],
      deductions: [],
      cadResult: 0,
      notes: [],
    }),
    null,
  );
});

test("Teilfläche unter 0,01 m² wird nicht gezeichnet, Nummern rücken auf", () => {
  const cad = {
    sourceId: "x",
    frameAngleDeg: 0,
    outline: [
      [0, 0],
      [4, 0],
      [4, 2],
      [0, 2],
    ] as [number, number][],
    parts: [
      {
        index: 1,
        shape: "rect" as const,
        a: 0.004,
        b: 2,
        polygon: [
          [0, 0],
          [0.004, 0],
          [0.004, 2],
          [0, 2],
        ] as [number, number][],
        line: 0,
      },
      {
        index: 2,
        shape: "rect" as const,
        a: 3.996,
        b: 2,
        polygon: [
          [0.004, 0],
          [4, 0],
          [4, 2],
          [0.004, 2],
        ] as [number, number][],
        line: 1,
      },
    ],
    deductions: [],
    cadResult: 8,
    notes: [],
  };
  const model = buildSketch(cad as never)!;
  assert.deepEqual(
    model.parts.map((p) => p.label.text),
    ["1"],
  );
});

test("Maßkette: Millimeter aus der CAD werden auf halbe Zentimeter gerundet", () => {
  assert.deepEqual(measureParts(3.469), { whole: "3,47" });
  assert.deepEqual(measureParts(3.467), { whole: "3,46", sup: "5" });
  assert.deepEqual(measureParts(2.001), { whole: "2,00" });
});

test("Versatz unter 1 cm: kein Maß „0,00…“, obere Kante bleibt bemaßt", () => {
  const outline: [number, number][] = [
    [0, 0],
    [3, 0],
    [3, 2.994],
    [2, 2.994],
    [2, 3],
    [0, 3],
  ];
  const model = buildSketch({
    sourceId: "x",
    frameAngleDeg: 0,
    outline,
    parts: [{ index: 1, shape: "rect", a: 3, b: 3, polygon: outline, line: 0 }],
    deductions: [],
    cadResult: 9,
    notes: [],
  } as never)!;
  const texts = model.dimensions.flatMap((d) => d.texts.map((t) => t.whole));
  assert.ok(!texts.some((t) => t.startsWith("0,0")), texts.join(" "));
  assert.deepEqual(
    model.dimensions
      .filter((d) => d.side === "top")
      .flatMap((d) => d.texts.map((t) => t.whole))
      .sort(),
    ["1,00", "2,00"],
  );
});

test("Mit 89,99° gezeichnete Wand wird trotzdem bemaßt", () => {
  // rechte Wand um 0,8 mm schief (≈ 0,01° auf 4,50 m)
  const outline: [number, number][] = [
    [0, 0],
    [3.5, 0],
    [3.5008, 4.5],
    [0, 4.5],
  ];
  const model = buildSketch({
    sourceId: "x",
    frameAngleDeg: 0,
    outline,
    parts: [{ index: 1, shape: "rect", a: 3.5, b: 4.5, polygon: outline, line: 0 }],
    deductions: [],
    cadResult: 15.75,
    notes: [],
  } as never)!;
  const sides = model.dimensions.map((d) => d.side).sort();
  assert.deepEqual(sides, ["left", "top"]);
  assert.deepEqual(model.dimensions.flatMap((d) => d.texts.map((t) => t.whole)).sort(), [
    "3,50",
    "4,50",
  ]);
});

test("Kleine Abzüge nebeneinander: Buchstaben überdecken weder Abzug noch einander", () => {
  const R = (x0: number, y0: number, x1: number, y1: number) =>
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ] as [number, number][];
  const piece = (polygon: [number, number][], line: number) => ({
    index: 1,
    shape: "rect",
    a: 0,
    b: 0,
    polygon,
    line,
  });
  // Gäste-WC: Schornstein in der Ecke, Vorbauwand direkt darunter an derselben Wand
  const s = buildSketch({
    sourceId: "wc",
    frameAngleDeg: 0,
    outline: R(0, 0, 1.29, 1.65),
    parts: [{ index: 1, shape: "rect", a: 1.29, b: 1.65, polygon: R(0, 0, 1.29, 1.65), line: 0 }],
    deductions: [
      {
        letter: "A",
        kind: "chimney",
        label: "",
        percent: 0,
        pieces: [piece(R(0, 1.495, 0.075, 1.65), 1)],
      },
      {
        letter: "B",
        kind: "lining",
        label: "",
        percent: 0,
        pieces: [piece(R(0, 0.75, 0.175, 1.45), 2)],
      },
    ],
    cadResult: 0,
    notes: [],
  } as never)!;
  const box = (p: { points: string; label: { x: number; y: number } }) => {
    const xy = p.points.split(" ").map((q) => q.split(",").map(Number));
    return {
      hatch: [
        Math.min(...xy.map((q) => q[0]!)),
        Math.max(...xy.map((q) => q[0]!)),
        Math.min(...xy.map((q) => q[1]!)),
        Math.max(...xy.map((q) => q[1]!)),
      ],
      label: [p.label.x - 10, p.label.x + 10, p.label.y - 9, p.label.y + 9],
    };
  };
  const [a, b] = s.deductions.map((d) => box(d.pieces[0]!));
  const overlap = (u: number[], v: number[]) =>
    u[0]! < v[1]! && u[1]! > v[0]! && u[2]! < v[3]! && u[3]! > v[2]!;
  assert.ok(!overlap(a!.label, b!.hatch), "A liegt nicht auf der Vorbauwand");
  assert.ok(!overlap(b!.label, a!.hatch), "B liegt nicht auf dem Schornstein");
  assert.ok(!overlap(a!.label, b!.label), "A und B überdecken sich nicht");
});
