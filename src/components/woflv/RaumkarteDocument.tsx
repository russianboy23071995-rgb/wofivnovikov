/** PDF-Layout „Raumkarte“ nach Entwurf (Design-Canvas „WoFlV Raumkarte“, 04.12.2026):
 *  Deckblatt, Legende, je Geschoss ein Abschnitt mit Raumkarten (Tabellen + Skizze + Ergebnisband),
 *  Fortsetzung über Seiten, Zusammenfassung mit allen Räumen. Ein Raum wird nie geteilt. */
import type { ReactNode } from "react";
import stampSignature from "@/assets/stamp_signature.png.asset.json";
import { Paginated, type DocBlock, type DocSection } from "@/components/doc/Paginated";
import { coverBlocks, PageFrame } from "@/components/woflv/doc-common";
import { RoomSketch } from "@/components/woflv/RoomSketch";
import { roomArea, sumAreas } from "@/lib/woflv/area";
import { COMPANY_NAME } from "@/lib/woflv/defaults";
import { formatArea, formatNumber } from "@/lib/woflv/format";
import {
  buildRoomCard,
  calcSegments,
  KIND_LABEL,
  RESULT_LABEL,
  visibleCad,
  type RoomCard,
} from "@/lib/woflv/room-card";
import { outdoorLabel } from "@/lib/woflv/outdoor";
import { DEDUCTION_COLORS } from "@/lib/woflv/sketch";
import type { FloorItem, ObjectInfo, RoomItem } from "@/lib/woflv/types";

interface Props {
  info: ObjectInfo;
  floors: FloorItem[];
  rooms: RoomItem[];
}

const KIND_CLASS = { living: "liv", usable: "use", none: "" } as const;

function Calc({ text }: { text: string }) {
  return (
    <>
      {calcSegments(text).map((seg, i) => (
        <span key={i}>
          {seg.text}
          {seg.sup ? <sup>{seg.sup}</sup> : null}
        </span>
      ))}
    </>
  );
}

function Chip({ children, bg, fg }: { children: ReactNode; bg: string; fg: string }) {
  return (
    <span className="rk-chip" style={{ background: bg, color: fg }}>
      {children}
    </span>
  );
}

function TableHead({ last, pct = "Anrechnung" }: { last: string; pct?: string }) {
  return (
    <tr>
      <th className="w1">Kürzel</th>
      <th>Bezeichnung</th>
      <th className="w3">Berechnung</th>
      <th className="n w4">
        Fläche <i>in m²</i>
      </th>
      <th className="n w5">{pct}</th>
      <th className="n w6">
        {last} <i>in m²</i>
      </th>
    </tr>
  );
}

function RoomCardView({ room, card }: { room: RoomItem; card: RoomCard }) {
  const kindClass = KIND_CLASS[room.areaKind];
  return (
    <article className="rk-rm">
      <div className="rk-rh">
        <div>
          <span className="rk-id">{room.number || "–"}</span>
          <strong>{room.name}</strong>
        </div>
        <span className={`rk-vp ${kindClass}`}>
          <b>{KIND_LABEL[room.areaKind]}</b>
          <strong>{formatArea(card.result)}</strong>
        </span>
      </div>
      <div className={`rk-rb${room.cad ? "" : " no-sketch"}`}>
        <div className="rk-bk">
          <div className="rk-bx">
            <div className="rk-cap">NETTO-GRUNDFLÄCHE</div>
            <table className="rk-rt">
              <tbody>
                <TableHead last="Ansatz" />
                {card.parts.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <Chip bg="#EFEFEF" fg="#333333">
                        {p.key}
                      </Chip>
                    </td>
                    <td>{p.name}</td>
                    <td>
                      <Calc text={p.calc} />
                    </td>
                    <td className="n">{formatNumber(p.area)}</td>
                    <td className="n">{p.factor}</td>
                    <td className="n">{formatNumber(p.value)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <td colSpan={5}>Netto-Grundfläche</td>
                  <td className="n">{formatArea(card.net)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {card.deductions.length > 0 ? (
            <div className="rk-bx">
              <div className="rk-cap ab">ABZÜGE</div>
              <table className="rk-rt">
                <tbody>
                  <TableHead last="Abzug" pct="Abzug in %" />
                  {card.deductions.map((d) => {
                    const c = DEDUCTION_COLORS[d.kind];
                    return [
                      <tr key={d.letter}>
                        <td>
                          <Chip bg={c.fill} fg={c.text}>
                            {d.letter}
                          </Chip>
                        </td>
                        <td>{d.name}</td>
                        <td>
                          <Calc text={d.calc} />
                        </td>
                        <td className="n">{formatNumber(d.area)}</td>
                        <td className={d.overmeasured ? "n over" : "n"} title={d.overmeasured ? "Grundfläche ≤ 0,10 m², § 3 Abs. 3 Nr. 1 WoFlV" : undefined}>{d.factor || "je Teil"}</td>
                        <td className="n">{formatNumber(d.deducted)}</td>
                      </tr>,
                      ...d.pieces.map((p) => (
                        <tr key={`${d.letter}${p.sub}`} className="sub">
                          <td />
                          <td className="ind">
                            {p.label}
                            <sub>{p.sub}</sub>
                          </td>
                          <td>
                            <Calc text={p.calc} />
                          </td>
                          <td className="n">{formatNumber(p.area)}</td>
                          <td className="n">{p.factor ?? ""}</td>
                          <td />
                        </tr>
                      )),
                    ];
                  })}
                  <tr className="sum">
                    <td colSpan={5}>Summe Abzüge</td>
                    <td className="n">{formatArea(card.deductionSum)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
        {room.cad ? (
          <RoomSketch cad={visibleCad(room)!} name={room.name} fit={{ width: 155, height: 240 }} />
        ) : null}
      </div>
      <div className={`rk-rf ${kindClass}`}>
        <table className="rk-rs">
          <tbody>
            <tr>
              <td>Netto-Grundfläche</td>
              <td className="n">{formatArea(card.net)}</td>
            </tr>
            {card.terraceFactor ? (
              <tr>
                <td>
                  {outdoorLabel(card.outdoorKind ?? "Terrasse", card.terraceFactor)}
                  {card.outdoorReason ? <span className="rk-reason">Begründung: {card.outdoorReason}</span> : null}
                </td>
                <td className="n">× {card.terraceFactor}</td>
              </tr>
            ) : card.deductions.length > 0 ? (
              <tr>
                <td>abzüglich Summe Abzüge</td>
                <td className="n">− {formatArea(card.deductionSum)}</td>
              </tr>
            ) : (
              <tr>
                <td>Abzüge</td>
                <td className="n">keine</td>
              </tr>
            )}
            <tr className="fin">
              <td>{RESULT_LABEL[room.areaKind]}</td>
              <td className="n">{formatArea(card.result)}</td>
            </tr>
          </tbody>
        </table>
        <div />
      </div>
    </article>
  );
}

const LEGEND: {
  kind: keyof typeof DEDUCTION_COLORS | "part" | "outdoor" | "wintergarden";
  title: string;
  pct: string;
  text: string;
  par: string;
}[] = [
  {
    kind: "part",
    title: "Teilflächen 1, 2, 3 …",
    pct: "100 %",
    text: "Die Grundfläche wird in Rechtecke und Dreiecke gegliedert. Die Ziffer in der Ecke verweist auf die zugehörige Zeile der Berechnungstabelle. Ermittelt wird ab der Vorderkante der fertigen Wandbekleidung. Bei einer lichten Raumhöhe von mindestens 2 m wird die Fläche voll angerechnet.",
    par: "§ 3 Abs. 1, § 4 Nr. 1 WoFlV",
  },
  {
    kind: "height_1_2",
    title: "Lichte Raumhöhe zwischen 1 und 2 m",
    pct: "50 %",
    text: "Grundflächen mit einer lichten Raumhöhe von mindestens 1 m und weniger als 2 m werden zur Hälfte angerechnet, etwa im Bereich von Dachschrägen.",
    par: "§ 4 Nr. 2 WoFlV",
  },
  {
    kind: "height_below_1",
    title: "Lichte Raumhöhe unter 1 m",
    pct: "0 %",
    text: "Grundflächen mit einer lichten Raumhöhe von weniger als 1 m werden nicht angerechnet. Bei Überschneidung mit dem Bereich zwischen 1 und 2 m gilt die geringere Anrechnung.",
    par: "Umkehrschluss aus § 4 Nr. 1 und 2 WoFlV",
  },
  {
    kind: "chimney",
    title: "Schornsteine, Pfeiler, Säulen",
    pct: "0 %",
    text: "Werden in Abzug gebracht, sofern sie höher als 1,50 m sind und ihre Grundfläche mehr als 0,1 m² beträgt.",
    par: "§ 3 Abs. 3 Nr. 1 WoFlV",
  },
  {
    kind: "lining",
    title: "Vormauerungen, Vorbauwände und Bekleidungen",
    pct: "0 %",
    text: "Beispielsweise Installationsvorwände im Sanitärbereich. Der Abzug erfolgt nach denselben Kriterien wie bei Schornsteinen.",
    par: "§ 3 Abs. 3 Nr. 1 WoFlV",
  },
  {
    kind: "niche",
    title: "Tür- und Fensternischen",
    pct: "0 %",
    text: "Türnischen werden nicht angerechnet. Fenster- und offene Wandnischen werden nur dann angerechnet, wenn sie bis zum Fußboden reichen und mehr als 0,13 m tief sind.",
    par: "§ 3 Abs. 3 Nr. 3 und 4 WoFlV",
  },
  {
    kind: "stair",
    title: "Treppen",
    pct: "0 %",
    text: "Treppen mit mehr als drei Steigungen sowie deren Treppenabsätze werden nicht angerechnet.",
    par: "§ 3 Abs. 3 Nr. 2 WoFlV",
  },
  {
    kind: "outdoor",
    title: "Terrassen, Freisitze, Loggien, Balkone, Dachgärten",
    pct: "25 %",
    text: "Diese Außenflächen werden in der Regel zu einem Viertel angerechnet, höchstens zur Hälfte. Freisitze werden wie Terrassen behandelt.",
    par: "§ 4 Nr. 4 WoFlV",
  },
  {
    kind: "wintergarden",
    title: "Unbeheizbare Wintergärten",
    pct: "50 %",
    text: "Unbeheizbare Wintergärten und ähnliche, nach allen Seiten geschlossene Räume werden zur Hälfte angerechnet.",
    par: "§ 4 Nr. 3 WoFlV",
  },
  {
    kind: "other",
    title: "Sonstige Abzugsflächen",
    pct: "nach Angabe",
    text: "Abzugsflächen, deren Art im Einzelfall festgelegt wird. Die Begründung ist in der Berechnungstabelle angegeben.",
    par: "WoFlV, je nach Einzelfall",
  },
];

function LegendSwatch({ kind, id }: { kind: (typeof LEGEND)[number]["kind"]; id: string }) {
  if (kind === "part") {
    return (
      <svg width="44" height="30" aria-hidden>
        <rect
          x="1"
          y="1"
          width="42"
          height="28"
          fill="#FBFBFB"
          stroke="#1a1a1a"
          strokeWidth="1.6"
        />
        <text x="37" y="25" textAnchor="end" fontSize="9" fontWeight="700" fill="#5E5E5E">
          1
        </text>
      </svg>
    );
  }
  if (kind === "outdoor" || kind === "wintergarden") {
    return (
      <svg width="44" height="30" aria-hidden>
        <rect x="1" y="1" width="42" height="28" fill="#F7F7F2" stroke="#1a1a1a" strokeWidth="1.6" strokeDasharray={kind === "outdoor" ? "4 2" : undefined} />
        {kind === "wintergarden" ? <path d="M15 1V29M29 1V29" stroke="#8C8C8C" strokeWidth="1" /> : null}
      </svg>
    );
  }
  if (kind === "other") {
    return (
      <svg width="44" height="30" aria-hidden>
        <rect
          x="1"
          y="1"
          width="42"
          height="28"
          fill="#F2F2F2"
          stroke="#8C8C8C"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }
  const c = DEDUCTION_COLORS[kind];
  const pattern =
    kind === "chimney" ? (
      <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
        <rect width="5" height="5" fill={c.fill} />
        <path d="M0 0L5 5M5 0L0 5" stroke={c.hatch} strokeWidth=".9" />
      </pattern>
    ) : (
      <pattern
        id={id}
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform={`rotate(${kind === "height_1_2" || kind === "niche" ? -45 : 45})`}
      >
        <rect width="6" height="6" fill={c.fill} />
        <line x1="0" y1="0" x2="0" y2="6" stroke={c.hatch} strokeWidth="1.2" />
      </pattern>
    );
  return (
    <svg width="44" height="30" aria-hidden>
      <defs>{pattern}</defs>
      <rect x="1" y="1" width="42" height="28" fill={`url(#${id})`} stroke={c.hatch} />
    </svg>
  );
}

function Legend({ hasWintergarden }: { hasWintergarden: boolean }) {
  return (
    <div className="rk-legend">
      <h1 className="rk-h1">So lesen Sie die Berechnung</h1>
      <p className="rk-lead">
        Jeder Raum wird in geometrisch einfache Teilflächen gegliedert und schematisch im Grundriss
        dargestellt. Farbig hinterlegte Bereiche kennzeichnen Flächen, die ganz oder anteilig in Abzug
        gebracht werden; Farbe und Kennbuchstabe entsprechen den Angaben in der Berechnungstabelle.
      </p>
      <div>
        {LEGEND.filter((row) => row.kind !== "wintergarden" || hasWintergarden).map((row, i) => {
          const c =
            row.kind === "part" || row.kind === "other" || row.kind === "outdoor" || row.kind === "wintergarden"
              ? null
              : DEDUCTION_COLORS[row.kind];
          return (
            <div key={row.kind} className="rk-lg">
              <LegendSwatch kind={row.kind} id={`rk-lg-${i}`} />
              <h3>{row.title}</h3>
              <span className="pct" style={c ? { background: c.fill, color: c.text } : undefined}>
                {row.pct}
              </span>
              <p>{row.text}</p>
              <span className="par">{row.par}</span>
            </div>
          );
        })}
      </div>
      <div className="rk-tips">
        <div>
          <div className="big">
            4,38<sup>5</sup>
          </div>
          <div>Die hochgestellte Ziffer 5 kennzeichnet einen halben Zentimeter: 4,385 m.</div>
        </div>
        <div>
          <div className="big">
            A, B, C<sub>1</sub>
          </div>
          <div>
            Kennbuchstaben bezeichnen Abzugsflächen; ein tiefgestellter Index kennzeichnet Teilflächen
            desselben Abzugs.
          </div>
        </div>
        <div>
          <div className="big">15,17 m²</div>
          <div>
            Berechnet wird mit den angegebenen Maßen; das Ergebnis wird kaufmännisch auf zwei
            Nachkommastellen gerundet. Summen werden mit ungerundeten Werten gebildet. Beim
            Nachrechnen mit den gerundeten Einzelwerten sind daher Abweichungen von 0,01 m² möglich.
          </div>
        </div>
      </div>
    </div>
  );
}

export function RaumkarteDocument({ info, floors, rooms }: Props) {
  const usedFloors = floors.filter((floor) => rooms.some((room) => room.floorId === floor.id));
  const cards = new Map(rooms.map((room) => [room.id, buildRoomCard(room)]));
  const areaOf = (room: RoomItem, kind: "living" | "usable") =>
    room.areaKind === kind ? roomArea(room) : 0;
  const floorTotals = usedFloors.map((floor) => {
    const floorRooms = rooms.filter((room) => room.floorId === floor.id);
    return {
      floor,
      rooms: floorRooms,
      living: sumAreas(floorRooms.map((room) => areaOf(room, "living"))),
      usable: sumAreas(floorRooms.map((room) => areaOf(room, "usable"))),
    };
  });
  const totalLiving = sumAreas(floorTotals.map((t) => t.living));
  const totalUsable = sumAreas(floorTotals.map((t) => t.usable));

  const blocks: DocBlock[] = coverBlocks(info);
  blocks.push({
    key: "legend",
    breakBefore: true,
    node: <Legend hasWintergarden={rooms.some((room) => /wintergarten/i.test(room.name))} />,
  });

  const sections: Record<string, DocSection> = {};
  floorTotals.forEach((t, floorIndex) => {
    const section = `floor-${t.floor.id}`;
    sections[section] = {
      className: "rk-fl",
      head: (continued, fromPage) => (
        <h1 className="rk-fh">
          {floorIndex + 1}.&nbsp;&nbsp;{t.floor.name}
          {continued ? <span className="cont"> (Fortsetzung von Seite {fromPage})</span> : null}
        </h1>
      ),
      continueNote: (nextPage) => (
        <div className="rk-cont-note">
          Fortsetzung {t.floor.name} auf Seite {nextPage} →
        </div>
      ),
    };
    t.rooms.forEach((room, i) => {
      blocks.push({
        key: `rk-room-${room.id}`,
        section,
        ...(i === 0 ? { breakBefore: true } : {}),
        ...(i === t.rooms.length - 1 ? { keepWithNext: true } : {}),
        node: <RoomCardView room={room} card={cards.get(room.id)!} />,
      });
    });
    blocks.push({
      key: `rk-floor-sum-${t.floor.id}`,
      section,
      node: (
        <table className="rk-fs">
          <tbody>
            <tr>
              <td>{t.floor.name} – Summe Wohnfläche:</td>
              <td className="x" />
              <td className={`v${t.living > 0 ? " on" : ""}`}>
                {t.living > 0 ? formatArea(t.living) : "–"}
              </td>
            </tr>
            <tr>
              <td>{t.floor.name} – Summe Nutzfläche:</td>
              <td className={`v${t.usable > 0 ? " on" : ""}`}>
                {t.usable > 0 ? formatArea(t.usable) : "–"}
              </td>
              <td className="x" />
            </tr>
          </tbody>
        </table>
      ),
    });
  });

  const summaryTable = (kind: "living" | "usable") => {
    const total = kind === "living" ? totalLiving : totalUsable;
    const cell = (value: ReactNode, own: boolean) =>
      own ? <td className="n">{value}</td> : <td className="n x" />;
    const row = (value: ReactNode) =>
      kind === "living" ? (
        <>
          {cell(null, false)}
          {cell(value, true)}
        </>
      ) : (
        <>
          {cell(value, true)}
          {cell(null, false)}
        </>
      );
    return (
      <table className="rk-st">
        <thead>
          <tr>
            <th>Bezeichnung</th>
            <th className="n">
              Nutzfläche <i>in m²</i>
            </th>
            <th className="n">
              Wohnfläche <i>in m²</i>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="tot">
            <td>Gesamtsumme {kind === "living" ? "Wohnfläche" : "Nutzfläche"}:</td>
            {row(formatArea(total))}
          </tr>
          <tr className="ba">
            <td colSpan={3}>bestehend aus:</td>
          </tr>
          {floorTotals.map((t) => {
            const own = t.rooms.filter((room) => room.areaKind === kind);
            return [
              <tr key={`in-${t.floor.id}`} className="in">
                <td>{t.floor.name}:</td>
                {row(formatArea(kind === "living" ? t.living : t.usable))}
              </tr>,
              ...(own.length === 0
                ? [
                    <tr key={`none-${t.floor.id}`} className="rr none">
                      <td>keine Räume mit {kind === "living" ? "Wohnfläche" : "Nutzfläche"}</td>
                      {row("")}
                    </tr>,
                  ]
                : own.map((room) => (
                    <tr key={`rr-${room.id}`} className="rr">
                      <td>{room.name}</td>
                      {row(formatArea(roomArea(room)))}
                    </tr>
                  ))),
            ];
          })}
        </tbody>
      </table>
    );
  };

  blocks.push({
    key: "rk-summary-heading",
    breakBefore: true,
    keepWithNext: true,
    node: <h1 className="rk-h1 rk-summary-h">Zusammenfassung</h1>,
  });
  blocks.push({ key: "rk-summary-living", node: summaryTable("living") });
  blocks.push({ key: "rk-summary-usable", keepWithNext: true, node: summaryTable("usable") });
  blocks.push({
    key: "rk-signoff",
    node: (
      <div className="rk-signoff">
        <div>Berechnung und Aufmaß aufgestellt durch</div>
        <img src={stampSignature.url} className="doc-stamp" alt={COMPANY_NAME} />
        <div>
          {info.footerLocation}, {info.footerDate}
        </div>
      </div>
    ),
  });

  return (
    <div className="doc-root rk-root">
      <Paginated
        blocks={blocks}
        sections={sections}
        renderPage={(body, pageIndex) => <PageFrame page={pageIndex + 1}>{body}</PageFrame>}
      />
    </div>
  );
}
