/** Optionaler Teil „Umbauter Raum“ im Berechnungsdokument (nach der Wohnflächenberechnung).
 *  Aufbau wie die Raumkarten: je Geschoss eine Karte (Grundfläche × Höhe), dann der Dachraum,
 *  zum Schluss eine Zusammenfassung. */
import type { DocBlock, DocSection } from "@/components/doc/Paginated";
import {
  computeVolume,
  formatDegree,
  formatVolumeMeasure,
  formatVolumeNumber as f2,
  ROOF_LABEL,
  type RoofResult,
  type StoreyResult,
} from "@/lib/woflv/volume";
import type { VolumeCalc } from "@/lib/woflv/types";

const m3 = (v: number) => `${f2(v)} m³`;
const m2 = (v: number) => `${f2(v)} m²`;

/** 8,755 → 8,75⁵ */
function Measure({ value }: { value: number }) {
  const t = formatVolumeMeasure(value);
  return t.length > 0 && t.split(",")[1]?.length === 3 ? (
    <>
      {t.slice(0, -1)}
      <sup>{t.slice(-1)}</sup>
    </>
  ) : (
    <>{t}</>
  );
}

/** Rechenweg mit hochgestellter halber-Zentimeter-Stelle (2,865 → 2,86⁵). */
function Calc({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\d+,\d{3})/).map((seg, i) =>
        /^\d+,\d{3}$/.test(seg) ? (
          <span key={i}>
            {seg.slice(0, -1)}
            <sup>{seg.slice(-1)}</sup>
          </span>
        ) : (
          <span key={i}>{seg}</span>
        ),
      )}
    </>
  );
}

function Head({ cols }: { cols: [string, string, string, string] }) {
  return (
    <tr>
      <th className="w1">{cols[0]}</th>
      <th>{cols[1]}</th>
      <th className="w3">{cols[2]}</th>
      <th className="n w6">{cols[3]}</th>
    </tr>
  );
}

function StoreyCard({ s, index }: { s: StoreyResult; index: number }) {
  return (
    <article className="rk-rm">
      <div className="rk-rh">
        <div>
          <span className="rk-id">{index + 1}</span>
          <strong>{s.storey.name}</strong>
        </div>
        <span className="rk-vp use">
          <b>UMBAUTER RAUM</b>
          <strong>{m3(s.volume)}</strong>
        </span>
      </div>
      <div className="rk-rb no-sketch">
        <div className="rk-bk">
          <div className="rk-bx">
            <div className="rk-cap">BRUTTO-GRUNDFLÄCHE (AUSSENMASSE)</div>
            <table className="rk-rt">
              <tbody>
                <Head cols={["Kürzel", "Bezeichnung", "Berechnung", "Fläche in m²"]} />
                {s.parts.map((p, i) => (
                  <tr key={p.id}>
                    <td>
                      <span className="rk-chip" style={{ background: "#EFEFEF", color: "#333" }}>
                        {i + 1}
                      </span>
                    </td>
                    <td>{p.name}</td>
                    <td>
                      <Measure value={p.a} /> m × <Measure value={p.b} /> m
                    </td>
                    <td className="n">{f2(p.area)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <td colSpan={3}>Brutto-Grundfläche</td>
                  <td className="n">{m2(s.area)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="rk-bx">
            <div className="rk-cap">GESCHOSSHÖHE</div>
            <table className="rk-rt">
              <tbody>
                <tr>
                  <td colSpan={3}>lichte Raumhöhe</td>
                  <td className="n w6">{f2(s.storey.clearHeight)} m</td>
                </tr>
                <tr>
                  <td colSpan={3}>Decke inkl. Fußbodenaufbau</td>
                  <td className="n">+ {f2(s.storey.slab)} m</td>
                </tr>
                <tr className="sum">
                  <td colSpan={3}>Geschosshöhe (OK Fußboden bis OK Fußboden)</td>
                  <td className="n">{f2(s.height)} m</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="rk-rf use">
        <table className="rk-rs">
          <tbody>
            <tr>
              <td>Brutto-Grundfläche × Geschosshöhe</td>
              <td className="n">
                {f2(s.area)} × {f2(s.height)}
              </td>
            </tr>
            <tr className="fin">
              <td>Umbauter Raum {s.storey.name}</td>
              <td className="n">{m3(s.volume)}</td>
            </tr>
          </tbody>
        </table>
        <div />
      </div>
    </article>
  );
}

/** Draufsicht des Dachs: Traufe, First, Grate, Maße. */
function RoofSketch({ calc, roof }: { calc: VolumeCalc; roof: RoofResult }) {
  const L = calc.roof.length;
  const B = calc.roof.width;
  if (!(L > 0 && B > 0)) return null;
  const s = Math.min(125 / L, 110 / B);
  const W = L * s;
  const D = B * s;
  const ox = 20;
  const oy = 16;
  const ry = oy + D / 2;
  const run = roof.kind === "hip" ? roof.hipRun * s : 0;
  const t = (x: number, y: number, text: string, rot = false) => (
    <text
      x={x}
      y={y}
      fontSize="8"
      textAnchor="middle"
      fill="#1a1a1a"
      transform={rot ? `rotate(-90 ${x} ${y})` : undefined}
    >
      {text}
    </text>
  );
  return (
    <svg width={W + 34} height={D + 48} aria-label="Dach, Draufsicht">
      <rect x={ox} y={oy} width={W} height={D} fill="#fbfbfb" stroke="#1a1a1a" strokeWidth="1.4" />
      <line x1={ox + run} y1={ry} x2={ox + W - run} y2={ry} stroke="#1a1a1a" strokeWidth="1.6" />
      {roof.kind === "hip"
        ? [
            [ox, oy, ox + run],
            [ox, oy + D, ox + run],
            [ox + W, oy, ox + W - run],
            [ox + W, oy + D, ox + W - run],
          ].map(([x1, y1, x2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={ry} stroke="#1a1a1a" strokeWidth=".8" />
          ))
        : null}
      {t(ox + W / 2, oy + D * 0.25 + 3, formatDegree(roof.longPitch ?? 0))}
      {roof.kind === "hip" && roof.hipPitch
        ? t(ox + run * 0.45, ry + 3, formatDegree(roof.hipPitch))
        : null}
      <line x1={ox} y1={oy + D + 12} x2={ox + W} y2={oy + D + 12} stroke="#333" strokeWidth=".5" />
      {t(ox + W / 2, oy + D + 23, f2(L))}
      {roof.kind === "hip" ? t(ox + W / 2, ry - 4, `First ${f2(calc.roof.ridge ?? 0)}`) : null}
      <line x1={ox - 10} y1={oy} x2={ox - 10} y2={oy + D} stroke="#333" strokeWidth=".5" />
      {t(ox - 13, oy + D / 2, f2(B), true)}
    </svg>
  );
}

function RoofCard({ calc, roof, index }: { calc: VolumeCalc; roof: RoofResult; index: number }) {
  const r = calc.roof;
  const half = (r.width || 0) / 2;
  return (
    <article className="rk-rm">
      <div className="rk-rh">
        <div>
          <span className="rk-id">{index}</span>
          <strong>
            Dachraum ({ROOF_LABEL[r.kind]}, {r.developed ? "ausgebaut" : "nicht ausgebaut"})
          </strong>
        </div>
        <span className="rk-vp use">
          <b>ANRECHNUNG</b>
          <strong>{m3(roof.counted)}</strong>
        </span>
      </div>
      <div className="rk-rb">
        <div className="rk-bk">
          <div className="rk-bx">
            <div className="rk-cap">DACHGEOMETRIE</div>
            <table className="rk-rt">
              <colgroup>
                <col />
                <col style={{ width: 150 }} />
              </colgroup>
              <tbody>
                <tr>
                  <td>Traufgrundfläche (Länge × Breite)</td>
                  <td className="n">
                    {f2(r.length)} m × {f2(r.width)} m
                  </td>
                </tr>
                {r.kind === "hip" ? (
                  <>
                    <tr>
                      <td>Firstlänge</td>
                      <td className="n">{f2(r.ridge ?? 0)} m</td>
                    </tr>
                    <tr>
                      <td>
                        Tiefe einer Walmfläche ({f2(r.length)} − {f2(r.ridge ?? 0)}) / 2
                      </td>
                      <td className="n">
                        <Measure value={roof.hipRun} /> m
                      </td>
                    </tr>
                  </>
                ) : null}
                <tr className="sum">
                  <td>
                    {roof.heightSource === "manual" ? (
                      "Firsthöhe über Traufe (Aufmaß)"
                    ) : roof.heightSource === "hip" ? (
                      <>
                        Firsthöhe über Traufe: <Measure value={roof.hipRun} /> m × tan{" "}
                        {formatDegree(r.hipPitch ?? 0)} (Walmfläche)
                      </>
                    ) : (
                      <>
                        Firsthöhe über Traufe: {f2(half)} m × tan {formatDegree(r.pitch)}
                      </>
                    )}
                  </td>
                  <td className="n">{f2(roof.height)} m</td>
                </tr>
                {roof.heightSource !== "long" && roof.longPitch ? (
                  <tr>
                    <td>Neigung der langen Dachflächen (ergibt sich)</td>
                    <td className="n">
                      {formatDegree(roof.longPitch, 1)}
                      {r.pitch > 0 ? ` (Aufmaß ${formatDegree(r.pitch)})` : ""}
                    </td>
                  </tr>
                ) : null}
                {roof.heightSource !== "hip" && roof.hipPitch ? (
                  <tr>
                    <td>Neigung der Walmflächen (ergibt sich)</td>
                    <td className="n">
                      {formatDegree(roof.hipPitch, 1)}
                      {r.hipPitch ? ` (Aufmaß ${formatDegree(r.hipPitch)})` : ""}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="rk-bx">
            <div className="rk-cap">RAUMINHALT DACHRAUM</div>
            <table className="rk-rt vol">
              <tbody>
                <Head cols={["Kürzel", "Bezeichnung", "Berechnung", "Inhalt in m³"]} />
                {roof.lines.map((l) => (
                  <tr key={l.key}>
                    <td>
                      <span className="rk-chip" style={{ background: "#EFEFEF", color: "#333" }}>
                        {l.key}
                      </span>
                    </td>
                    <td>{l.name}</td>
                    <td>
                      <Calc text={l.calc} />
                    </td>
                    <td className="n">{f2(l.value)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <td colSpan={3}>Rauminhalt Dachraum</td>
                  <td className="n">{m3(roof.volume)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <RoofSketch calc={calc} roof={roof} />
      </div>
      <div className="rk-rf use">
        <table className="rk-rs">
          <tbody>
            <tr>
              <td>
                {r.developed
                  ? "Ausgebauter Dachraum: voll angerechnet"
                  : "Nicht ausgebauter Dachraum: zu einem Drittel angerechnet"}
              </td>
              <td className="n">
                {f2(roof.volume)} × {r.developed ? "1" : "1/3"}
              </td>
            </tr>
            <tr className="fin">
              <td>Umbauter Raum Dachraum</td>
              <td className="n">{m3(roof.counted)}</td>
            </tr>
          </tbody>
        </table>
        <div />
      </div>
    </article>
  );
}

/** Blöcke für den Teil „Umbauter Raum“; leer, wenn nicht gewählt. */
export function volumeBlocks(calc: VolumeCalc | undefined): {
  blocks: DocBlock[];
  sections: Record<string, DocSection>;
} {
  if (!calc?.enabled) return { blocks: [], sections: {} };
  const result = computeVolume(calc);
  const slabs = [...new Set(calc.storeys.map((s) => f2(s.slab)))];
  const roofText = result.roof
    ? result.roof.heightFromPitch
      ? result.roof.heightSource === "hip"
        ? " Die Firsthöhe ist aus Firstlänge und Neigung der Walmflächen hergeleitet."
        : " Die Firsthöhe ist aus Traufbreite und Dachneigung hergeleitet."
      : ""
    : "";
  const blocks: DocBlock[] = [
    {
      key: "vol-heading",
      breakBefore: true,
      keepWithNext: true,
      node: (
        <div>
          <h1 className="rk-h1 rk-summary-h">Berechnung des umbauten Raums</h1>
          <p className="rk-lead">
            In Anlehnung an DIN 277 (1950), vereinfacht. Voll angerechnet wird der Baukörper
            zwischen den Außenflächen der Außenwände, der Oberfläche des untersten Fußbodens und der
            Oberfläche des Fußbodens über dem obersten Vollgeschoss; der nicht ausgebaute Dachraum
            zählt zu einem Drittel. Je Geschoss wird die Brutto-Grundfläche aus den Außenmaßen mit
            der Geschosshöhe multipliziert. Decken inkl. Fußbodenaufbau sind mit {slabs.join(" / ")}{" "}
            m angesetzt.
            {roofText} Terrassen, Dachüberstände und untergeordnete Bauteile bleiben
            unberücksichtigt.
          </p>
        </div>
      ),
    },
  ];
  const sections: Record<string, DocSection> = {
    vol: {
      className: "rk-fl",
      head: (continued, fromPage) => (
        <h1 className="rk-fh">
          Umbauter Raum
          {continued ? <span className="cont"> (Fortsetzung von Seite {fromPage})</span> : null}
        </h1>
      ),
      continueNote: (nextPage) => (
        <div className="rk-cont-note">Fortsetzung auf Seite {nextPage} →</div>
      ),
    },
  };
  result.storeys.forEach((s, i) =>
    blocks.push({
      key: `vol-st-${s.storey.id}`,
      section: "vol",
      node: <StoreyCard s={s} index={i} />,
    }),
  );
  if (result.roof) {
    blocks.push({
      key: "vol-roof",
      section: "vol",
      node: <RoofCard calc={calc} roof={result.roof} index={result.storeys.length + 1} />,
    });
  }
  blocks.push({
    key: "vol-summary",
    node: (
      <table className="rk-st" style={{ marginTop: 18 }}>
        <thead>
          <tr>
            <th>Bereich</th>
            <th>Berechnung</th>
            <th className="n">
              Umbauter Raum <i>in m³</i>
            </th>
          </tr>
        </thead>
        <tbody>
          {result.storeys.map((s) => (
            <tr key={s.storey.id} className="rr">
              <td style={{ paddingLeft: 10 }}>{s.storey.name}</td>
              <td>
                {m2(s.area)} × {f2(s.height)} m
              </td>
              <td className="n">{f2(s.volume)}</td>
            </tr>
          ))}
          {result.roof ? (
            <tr className="rr">
              <td style={{ paddingLeft: 10 }}>
                Dachraum{calc.roof.developed ? "" : ", nicht ausgebaut"}
              </td>
              <td>
                {m3(result.roof.volume)} × {calc.roof.developed ? "1" : "1/3"}
              </td>
              <td className="n">{f2(result.roof.counted)}</td>
            </tr>
          ) : null}
          <tr className="tot">
            <td colSpan={2}>
              Umbauter Raum gesamt (rd. {Math.round(result.total).toLocaleString("de-DE")} m³):
            </td>
            <td className="n">{m3(result.total)}</td>
          </tr>
        </tbody>
      </table>
    ),
  });
  if (calc.note?.trim()) {
    blocks.push({ key: "vol-note", node: <p className="rk-lead">{calc.note}</p> });
  }
  return { blocks, sections };
}
