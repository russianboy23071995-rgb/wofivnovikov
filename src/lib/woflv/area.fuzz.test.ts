/** Zufallsprüfung der Flächenberechnung gegen eine exakte Referenz (Bruchrechnung mit BigInt, kein Gleitkomma).
 *  Regel: jedes Maß kaufmännisch auf 2 Stellen, dann Teilflächen rechnen,
 *  Raumfläche = Σ Grundflächen − Σ Abzug × Faktor, Ergebnis kaufmännisch auf 2 Stellen. */
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { roomArea, sumAreas } from "./area";

type Q = { n: bigint; d: bigint };
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
const q = (n: bigint, d = 1n): Q => {
  const g = gcd(n, d) || 1n;
  return d < 0n ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g };
};
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
/** Kaufmännisch auf 2 Stellen (a ≥ 0). */
function r2(a: Q): Q {
  const x = a.n * 100n;
  const fl = x / a.d;
  return q((x - fl * a.d) * 2n >= a.d ? fl + 1n : fl, 100n);
}
const dec = (s: string): Q => {
  const [w, f = ""] = s.split(",");
  return q(BigInt(w + f), 10n ** BigInt(f.length));
};
const toNum = (a: Q) => Number(a.n) / Number(a.d);

let seed = 20261203;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
/** Maß mit 1–4 Nachkommastellen, 30 % genau auf der Rundungsgrenze ,xx5. */
function dim(max = 9): string {
  if (rnd() < 0.3) return (Math.floor(rnd() * max * 100) / 100 + 0.005).toFixed(3).replace(".", ",");
  return (0.05 + rnd() * max).toFixed(1 + Math.floor(rnd() * 4)).replace(".", ",");
}
const FACTORS = ["0 %", "25 %", "50 %", "75 %", "100 %"];
const pctQ = (f: string) => q(BigInt(parseInt(f)), 100n);

/** Zufällige Teilfläche: Rechteck, Dreieck, Trapez oder Rechteck × Anzahl. Liefert Text + exakten Wert. */
function shape(): { text: string; value: Q } {
  const kind = rnd();
  const a = dim(), b = dim();
  if (kind < 0.45) return { text: `${a} m x ${b} m`, value: mul(r2(dec(a)), r2(dec(b))) };
  if (kind < 0.75) return { text: `${a} m x ${b} m / 2`, value: div(mul(r2(dec(a)), r2(dec(b))), q(2n)) };
  if (kind < 0.9) {
    const h = dim();
    return {
      text: `(${a} m + ${b} m) / 2 x ${h} m`,
      value: mul(div(add(r2(dec(a)), r2(dec(b))), q(2n)), r2(dec(h))),
    };
  }
  const n = 2 + Math.floor(rnd() * 3);
  return { text: `${a} m x ${b} m x ${n}`, value: mul(mul(r2(dec(a)), r2(dec(b))), q(BigInt(n))) };
}

test("Zufallsräume (Rechteck, Dreieck, Trapez, Abzüge 0–100 %, Terrassen) stimmen exakt mit der Referenz", () => {
  const failures: string[] = [];
  let floorExpected = q(0n);
  const floorAreas: number[] = [];
  for (let k = 0; k < 30000; k++) {
    const lines: string[] = [];
    let base = q(0n);
    const nBase = 1 + Math.floor(rnd() * 4);
    for (let i = 0; i < nBase; i++) {
      const s = shape();
      lines.push(`${i ? "+ " : ""}${s.text}`);
      base = add(base, s.value);
    }
    const factors: Record<number, string> = {};
    let ded = q(0n);
    if (rnd() < 0.7) {
      lines.push("Abzüge und Dachschrägen:");
      const nDed = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < nDed; i++) {
        const a = dim(2), b = dim(3);
        const tri = rnd() < 0.3;
        const f = pick(FACTORS);
        factors[lines.length] = f;
        lines.push(`- ${a} m x ${b} m${tri ? " / 2" : ""}`);
        let v = mul(r2(dec(a)), r2(dec(b)));
        if (tri) v = div(v, q(2n));
        ded = add(ded, mul(v, pctQ(f)));
      }
    }
    const terrace = rnd() < 0.05;
    const roomFactor = pick(FACTORS);
    const total = terrace ? mul(base, pctQ(roomFactor)) : sub(base, ded);
    const expected = total.n <= 0n ? 0 : toNum(r2(total));
    const got = roomArea({ rawArea: 0, calculationLines: lines, deductionFactors: factors as never, factor: roomFactor, terrace });
    if (got !== expected && failures.length < 5) failures.push(`${lines.join(" | ")} → erwartet ${expected}, erhalten ${got}`);
    floorAreas.push(got);
    floorExpected = add(floorExpected, total.n <= 0n ? q(0n) : r2(total));
  }
  assert.deepEqual(failures, []);
  assert.equal(sumAreas(floorAreas), toNum(r2(floorExpected)));
});
