import logoIcon from "@/assets/logo_icon.png.asset.json";
import stampSignature from "@/assets/stamp_signature.png.asset.json";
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
  deductionFactorFor,
  formatArea,
  nameLines,
  toCalcLines,
  toPrefaceBlocks,
} from "@/lib/woflv/format";
import { roomArea, sumAreas } from "@/lib/woflv/area";
import { Paginated, type DocBlock, type DocTable } from "@/components/doc/Paginated";

const calcLinesFor = (room: { calculationLines: string[]; terrace?: boolean; measureDigits?: 2 | 3 }) =>
  toCalcLines(room.calculationLines, room.measureDigits).filter(
    (l) => !room.terrace || !(l.deduction || (l.section && !l.base)),
  );
import type { FloorItem, ObjectInfo, RoomItem } from "@/lib/woflv/types";

interface Props {
  info: ObjectInfo;
  floors: FloorItem[];
  rooms: RoomItem[];
}

function PageFrame({ page, children }: { page: number; children: React.ReactNode }) {
  return (
    <section className="doc-page">
      <header className="doc-header">
        <img src={logoIcon.url} alt="" className="doc-header-logo" />
        <div>
          <div className="doc-company">{COMPANY_NAME}</div>
          <div className="doc-tagline">{COMPANY_TAGLINE}</div>
        </div>
      </header>
      <div className="doc-body doc-page-body" data-page-body>
        {children}
      </div>
      <footer className="doc-footer">
        <div className="doc-footer-left">
          <div>{FOOTER_WEBSITE}</div>
          <div>{FOOTER_EMAIL}</div>
        </div>
        <div className="doc-footer-page">{page}</div>
        <div className="doc-footer-right">
          <img src={logoIcon.url} alt="" />
        </div>
      </footer>
    </section>
  );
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
  // Faktor je Teilfläche nur zeigen, wenn mindestens eine Teilfläche nicht voll zählt
  const showPartFactors = Object.values(room.partFactors ?? {}).some((f) => f !== "100 %");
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
                <span className="calc-line calc-name">{room.deductionNames[line.sourceIndex]}</span>
              ) : null}
              <span className="calc-line">
                <span className="calc-prefix">{line.prefix}</span>
                <span>{line.body}</span>
              </span>
            </span>
          ),
        )}
      </td>
      <td className="col-factor">
        {room.calculationLines.length === 0 ? room.factor.replace(" ", "") : null}
        {lines.map((line, i) => (
          <span key={i}>
            {line.deduction && !line.section && room.deductionNames?.[line.sourceIndex] ? (
              <span className="calc-line calc-name">{"\u00a0"}</span>
            ) : null}
            <span className={line.section ? "calc-section" : "calc-line"}>
              <span>
                {i === 0
                  ? room.factor.replace(" ", "")
                  : line.deduction && !line.section
                    ? deductionFactorFor(room.deductionFactors, line.sourceIndex).replace(" ", "")
                    : showPartFactors && !line.section
                      ? (room.partFactors?.[line.sourceIndex] ?? "100 %").replace(" ", "")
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

export function DocumentPreview({ info, floors, rooms }: Props) {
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

  const prefaceBlocks = toPrefaceBlocks(info.prefaceText);
  const blocks: DocBlock[] = [];

  blocks.push({
    key: "title",
    node: (
      <div className="doc-title">
        <div>{DOCUMENT_TITLE_LINE_1}</div>
        <div>{DOCUMENT_TITLE_LINE_2}</div>
        <div>{DOCUMENT_SUBTITLE}</div>
      </div>
    ),
  });
  blocks.push({
    key: "object",
    node: (
      <>
        <h2 className="doc-h2">Zum Objekt:</h2>
        <table className="doc-fields">
          <tbody>
            <tr>
              <td className="doc-field-label">Bezeichnung:</td>
              <td className="doc-field-value">{info.objectName}</td>
            </tr>
            <tr>
              <td className="doc-field-label">Adresse:</td>
              <td className="doc-field-value">{info.address}</td>
            </tr>
          </tbody>
        </table>
      </>
    ),
  });
  if (info.objectDescription.trim()) {
    blocks.push({
      key: "description",
      node: (
        <div className="doc-text-section">
          <h3>Objektbeschreibung</h3>
          {info.objectDescription
            .split(/\n\s*\n/)
            .filter(Boolean)
            .map((part, index) => (
              <p key={index}>{part}</p>
            ))}
        </div>
      ),
    });
  }
  blocks.push({
    key: "preface-title",
    keepWithNext: true,
    node: <h2 className="doc-h2 doc-preface-title">{PREFACE_TITLE}</h2>,
  });
  prefaceBlocks.forEach((block, index) => {
    blocks.push({
      key: `preface-${index}`,
      node: (
        <div className="doc-preface">
          <p>
            {block.title ? (
              <>
                <strong>{block.title}</strong>
                <br />
              </>
            ) : null}
            {block.body.split("\n").map((line, lineIndex) => (
              <span key={lineIndex}>
                {line}
                <br />
              </span>
            ))}
          </p>
        </div>
      ),
    });
  });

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
        <img src={stampSignature.url} className="doc-stamp" alt={COMPANY_NAME} />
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
