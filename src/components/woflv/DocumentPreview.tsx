import logoIcon from "@/assets/logo_icon.png.asset.json";
import stampUrl from "@/assets/stempel.png";
import {
  COMPANY_NAME,
  COMPANY_TAGLINE,
  DOCUMENT_SUBTITLE,
  DOCUMENT_TITLE_LINE_1,
  DOCUMENT_TITLE_LINE_2,
  FOOTER_EMAIL,
  FOOTER_WEBSITE,
  PREFACE_TITLE,
} from "@/lib/woflv/defaults";
import {
  formatArea,
  nameLines,
  toCalcLines,
  toPrefaceBlocks,
} from "@/lib/woflv/format";
import { emptyDeductionLines, negligibleParts, roomArea, roomFactor, sumAreas } from "@/lib/woflv/area";
import { effectiveDeductionFactor } from "@/lib/woflv/deduction-kind";
import { exportDeductionName } from "@/lib/woflv/room-card";
import { outdoorNote } from "@/lib/woflv/outdoor";
import { Paginated, type DocBlock, type DocTable } from "@/components/doc/Paginated";
import { coverBlocks, PageFrame } from "@/components/woflv/doc-common";
import { RaumkarteDocument } from "@/components/woflv/RaumkarteDocument";

/** Rechenweg-Zeilen fürs Dokument: ohne vernachlässigbare Teilflächen und ohne leere Abzüge (ein Maß 0);
 *  bleibt kein Abzug übrig, entfällt auch die Überschrift „Abzüge“. */
const calcLinesFor = (room: { calculationLines: string[]; terrace?: boolean; measureDigits?: 2 | 3 }) => {
  const skip = new Set([...negligibleParts(room), ...emptyDeductionLines(room)]);
  const lines = toCalcLines(room.calculationLines, room.measureDigits, skip);
  const hasDeductions = lines.some((l) => l.deduction && !l.section);
  return lines.filter((l) =>
    room.terrace || !hasDeductions ? !(l.deduction || (l.section && !l.base)) : true,
  );
};
import type { FloorItem, ObjectInfo, RoomItem } from "@/lib/woflv/types";

interface Props {
  info: ObjectInfo;
  floors: FloorItem[];
  rooms: RoomItem[];
}

const ROOM_HEAD = (
  <tr>
    <th className="col-room">RAUM</th>
    <th className="col-name">BEZEICHNUNG</th>
    <th className="col-calc">BERECHNUNG</th>
    <th className="col-factor">ANRECHNUNGSFAKTOR</th>
    <th className="col-area">NUTZFLÄCHE</th>
    <th className="col-area">WOHNFLÄCHE</th>
  </tr>
);

function RoomRow({ room, index }: { room: RoomItem; index: number }) {
  const lines = calcLinesFor(room);
  const area = roomArea(room);
  return (
    <tr>
      <td className="col-room">{String(index + 1).padStart(2, "0")}</td>
      <td className="col-name">
        {nameLines(room.name).map((line, i) => (
          <span key={i} className="doc-line">
            {line}
          </span>
        ))}
      </td>
      <td className="col-calc">
        {lines.map((line, i) =>
          line.section ? (
            <span key={i} className="calc-section">
              {line.body}
            </span>
          ) : (
            <span key={i}>
              {line.deduction && room.deductionNames?.[line.sourceIndex] ? (
                <span className="calc-line calc-name">{exportDeductionName(room.deductionNames[line.sourceIndex]!)}</span>
              ) : null}
              <span className="calc-line">
                <span className="calc-prefix">{line.prefix}</span>
                <span>{line.body}</span>
              </span>
            </span>
          ),
        )}
        {room.terrace && outdoorNote(room.factor, room.outdoorFactorReason) ? (
          <span className="calc-line calc-note">{outdoorNote(room.factor, room.outdoorFactorReason)}</span>
        ) : null}
      </td>
      <td className="col-factor">
        {room.calculationLines.length === 0 ? roomFactor(room).replace(" ", "") : null}
        {lines.map((line, i) => (
          <span key={i}>
            {line.deduction && !line.section && room.deductionNames?.[line.sourceIndex] ? (
              <span className="calc-line calc-name">{"\u00a0"}</span>
            ) : null}
            <span className={line.section ? "calc-section" : "calc-line"}>
              <span>
                {i === 0
                  ? roomFactor(room).replace(" ", "")
                  : line.deduction && !line.section
                    ? effectiveDeductionFactor(room, line.sourceIndex).replace(" ", "")
                    : "\u00a0"}
              </span>
            </span>
          </span>
        ))}
      </td>
      <td className={`col-area${room.areaKind === "usable" ? "" : " doc-cell-muted"}`}>
        {room.areaKind === "usable" ? formatArea(area) : ""}
      </td>
      <td className={`col-area${room.areaKind === "living" ? "" : " doc-cell-muted"}`}>
        {room.areaKind === "living" ? formatArea(area) : ""}
      </td>
    </tr>
  );
}

export function DocumentPreview(props: Props) {
  return props.info.layout === "classic" ? <ClassicDocument {...props} /> : <RaumkarteDocument {...props} />;
}

/** Bisheriges Tabellen-Layout (eine Zeile je Raum). */
function ClassicDocument({ info, floors, rooms }: Props) {
  const usedFloors = floors.filter((floor) => rooms.some((room) => room.floorId === floor.id));

  const areaOf = (room: RoomItem, kind: "living" | "usable") =>
    room.areaKind === kind ? roomArea(room) : 0;

  const floorTotals = floors.map((floor) => {
    const floorRooms = rooms.filter((room) => room.floorId === floor.id);
    return {
      floor,
      living: sumAreas(floorRooms.map((room) => areaOf(room, "living"))),
      usable: sumAreas(floorRooms.map((room) => areaOf(room, "usable"))),
    };
  });

  const totalLiving = sumAreas(floorTotals.map((item) => item.living));
  const totalUsable = sumAreas(floorTotals.map((item) => item.usable));

  const blocks: DocBlock[] = coverBlocks(info);

  usedFloors.forEach((floor, floorIndex) => {
    const floorRooms = rooms.filter((room) => room.floorId === floor.id);
    const totals = floorTotals.find((item) => item.floor.id === floor.id)!;
    const table = `floor-${floor.id}`;
    blocks.push({
      key: `floor-${floor.id}`,
      breakBefore: true,
      keepWithNext: true,
      node: (
        <h2 className="doc-floor-heading">
          {floorIndex + 1}.&nbsp;&nbsp;{floor.name}
        </h2>
      ),
    });
    floorRooms.forEach((room, roomIndex) => {
      blocks.push({
        key: `room-${room.id}`,
        table,
        keepWithNext: roomIndex === floorRooms.length - 1,
        node: <RoomRow room={room} index={roomIndex} />,
      });
    });
    blocks.push({
      key: `floor-sum-${floor.id}`,
      table,
      node: (
        <>
          <tr className="doc-sum-row">
            <td colSpan={4}>{floor.name} - Summe Wohnfläche:</td>
            <td className="col-area doc-cell-muted" />
            <td className="col-area">{totals.living > 0 ? formatArea(totals.living) : ""}</td>
          </tr>
          <tr className="doc-sum-row">
            <td colSpan={4}>{floor.name} - Summe Nutzfläche:</td>
            <td className="col-area">{totals.usable > 0 ? formatArea(totals.usable) : ""}</td>
            <td className="col-area doc-cell-muted" />
          </tr>
        </>
      ),
    });
  });

  blocks.push({
    key: "summary-heading",
    breakBefore: true,
    keepWithNext: true,
    node: <h2 className="doc-summary-heading">Zusammenfassung</h2>,
  });
  blocks.push({
    key: "summary-living",
    table: "summary",
    keepWithNext: true,
    node: (
      <>
        <tr className="doc-sum-row">
          <td>Gesamtsumme Wohnfläche:</td>
          <td className="col-area doc-cell-muted" />
          <td className="col-area">{formatArea(totalLiving)}</td>
        </tr>
        <tr>
          <td className="doc-subheading" colSpan={3}>
            bestehend aus:
          </td>
        </tr>
        {floorTotals.map((item) => (
          <tr key={`living-${item.floor.id}`}>
            <td className="doc-indent">{item.floor.name}:</td>
            <td className="col-area doc-cell-muted" />
            <td className="col-area">{formatArea(item.living)}</td>
          </tr>
        ))}
      </>
    ),
  });
  blocks.push({
    key: "summary-usable",
    table: "summary",
    keepWithNext: true,
    node: (
      <>
        <tr className="doc-sum-row">
          <td>Gesamtsumme Nutzfläche:</td>
          <td className="col-area">{formatArea(totalUsable)}</td>
          <td className="col-area doc-cell-muted" />
        </tr>
        <tr>
          <td className="doc-subheading" colSpan={3}>
            bestehend aus:
          </td>
        </tr>
        {floorTotals.map((item) => (
          <tr key={`usable-${item.floor.id}`}>
            <td className="doc-indent">{item.floor.name}:</td>
            <td className="col-area">{formatArea(item.usable)}</td>
            <td className="col-area doc-cell-muted" />
          </tr>
        ))}
      </>
    ),
  });
  blocks.push({
    key: "signoff",
    node: (
      <div className="doc-signoff">
        <p>Wohnflächenberechnung erstellt durch</p>
        <img src={stampUrl} className="doc-stamp" alt={COMPANY_NAME} />
        <p>
          {info.footerLocation}, {info.footerDate}
        </p>
      </div>
    ),
  });

  const tables: Record<string, DocTable> = {
    summary: {
      className: "doc-table doc-summary-table",
      head: (
        <tr>
          <th className="col-sum-label">BEZEICHNUNG</th>
          <th className="col-area">NUTZFLÄCHE</th>
          <th className="col-area">WOHNFLÄCHE</th>
        </tr>
      ),
    },
  };
  usedFloors.forEach((floor) => {
    tables[`floor-${floor.id}`] = { className: "doc-table", head: ROOM_HEAD };
  });

  return (
    <div className="doc-root">
      <Paginated
        blocks={blocks}
        tables={tables}
        renderPage={(body, pageIndex) => <PageFrame page={pageIndex + 1}>{body}</PageFrame>}
      />
    </div>
  );
}
