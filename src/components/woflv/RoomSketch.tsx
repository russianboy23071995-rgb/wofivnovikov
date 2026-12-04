import { useId } from "react";
import { buildSketch, DEDUCTION_COLORS, type SketchModel } from "@/lib/woflv/sketch";
import type { CadDeductionKind, CadRoomGeometry } from "@/lib/woflv/types";

/** SVG-Einheiten → Pixel; fest, damit Schrift und Strich in allen Skizzen gleich groß sind. */
const PX_PER_UNIT = 0.7;

function Pattern({ id, kind }: { id: string; kind: CadDeductionKind }) {
  const c = DEDUCTION_COLORS[kind];
  if (kind === "chimney") {
    return (
      <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
        <rect width="5" height="5" fill={c.fill} />
        <path d="M0 0L5 5M5 0L0 5" stroke={c.hatch} strokeWidth=".9" />
      </pattern>
    );
  }
  const size = kind === "height_1_2" ? 7 : 6;
  const angle = kind === "height_1_2" || kind === "niche" ? -45 : 45;
  return (
    <pattern
      id={id}
      width={size}
      height={size}
      patternUnits="userSpaceOnUse"
      patternTransform={`rotate(${angle})`}
    >
      <rect width={size} height={size} fill={c.fill} />
      <line x1="0" y1="0" x2="0" y2={size} stroke={c.hatch} strokeWidth="1.2" />
    </pattern>
  );
}

/** Raumskizze nach Entwurf; ohne CAD-Geometrie nichts. */
export function RoomSketch({
  cad,
  name,
  scale = PX_PER_UNIT,
  fit,
}: {
  cad: CadRoomGeometry;
  name?: string;
  scale?: number;
  /** Höchstmaße in px; die Skizze wird bei Bedarf verkleinert. */
  fit?: { width: number; height: number };
}) {
  const uid = useId().replace(/:/g, "");
  const model: SketchModel | null = buildSketch(cad);
  if (!model) return null;
  const k = fit ? Math.min(scale, fit.width / model.width, fit.height / model.height) : scale;
  const pid = (kind: CadDeductionKind) => `sk-${uid}-${kind}`;
  return (
    <svg
      viewBox={`0 0 ${model.width} ${model.height}`}
      width={Math.round(model.width * k)}
      height={Math.round(model.height * k)}
      role="img"
      aria-label={`Grundrissskizze${name ? ` ${name}` : ""}`}
      style={{ fontFamily: "'Open Sans', sans-serif", maxWidth: "100%", height: "auto" }}
    >
      <defs>
        {model.kinds.map((kind) => (
          <Pattern key={kind} id={pid(kind)} kind={kind} />
        ))}
      </defs>
      <polygon points={model.outline} fill="#FBFBFB" />
      {model.deductions.map((d, i) =>
        d.pieces.map((p, j) => (
          <polygon
            key={`d${i}-${j}`}
            points={p.points}
            fill={`url(#${pid(d.kind)})`}
            stroke={
              d.kind === "chimney" || d.kind === "lining" ? DEDUCTION_COLORS[d.kind].hatch : "none"
            }
            strokeWidth={d.kind === "chimney" ? 1 : 0.8}
          />
        )),
      )}
      {model.parts.length > 1
        ? model.parts.map((p, i) => (
            <polygon
              key={`p${i}`}
              points={p.points}
              fill="none"
              stroke="#8C8C8C"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
          ))
        : null}
      <polygon
        points={model.outline}
        fill="none"
        stroke="#1a1a1a"
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />
      <g fontSize="13" fontWeight="700">
        {model.deductions.map((d, i) =>
          d.pieces.map((p, j) => {
            const w = p.label.sub ? 30 : 20;
            return (
              <g key={`l${i}-${j}`}>
                <rect x={p.label.x - w / 2} y={p.label.y - 9} width={w} height="18" fill="#fff" />
                <text
                  x={p.label.x}
                  y={p.label.y + 4.5}
                  textAnchor="middle"
                  fill={DEDUCTION_COLORS[d.kind].text}
                >
                  {p.label.text}
                  {p.label.sub ? (
                    <tspan fontSize="9" dy="2">
                      {p.label.sub}
                    </tspan>
                  ) : null}
                </text>
              </g>
            );
          }),
        )}
      </g>
      <g fontSize="13" fontWeight="700" fill="#5E5E5E">
        {model.parts.map((p, i) => (
          <text key={`n${i}`} x={p.label.x} y={p.label.y} textAnchor={p.label.anchor}>
            {p.label.text}
          </text>
        ))}
      </g>
      <g stroke="#5E5E5E" strokeWidth="1" fill="none">
        {model.dimensions.map((d, i) => (
          <g key={`m${i}`}>
            <line x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} />
            {d.ticks.map(([x, y], k) =>
              d.vertical ? (
                <line key={k} x1={x - 5} y1={y} x2={x + 5} y2={y} />
              ) : (
                <line key={k} x1={x} y1={y - 5} x2={x} y2={y + 5} />
              ),
            )}
          </g>
        ))}
      </g>
      <g fontSize="14" fill="#1a1a1a">
        {model.dimensions.flatMap((d, i) =>
          d.texts.map((t, k) => (
            <text
              key={`t${i}-${k}`}
              x={t.x}
              y={t.y}
              textAnchor="middle"
              {...(t.rotate ? { transform: `rotate(${t.rotate} ${t.x} ${t.y})` } : {})}
            >
              {t.whole}
              {t.sup ? (
                <tspan fontSize="9" dy="-5">
                  {t.sup}
                </tspan>
              ) : null}
            </text>
          )),
        )}
      </g>
    </svg>
  );
}
