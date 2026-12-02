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
import { roomArea } from "@/lib/woflv/area";

const calcLinesFor = (room: { calculationLines: string[]; terrace?: boolean }) =>
  toCalcLines(room.calculationLines).filter(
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
      <div className="doc-body">{children}</div>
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

export function DocumentPreview({ info, floors, rooms }: Props) {
  const usedFloors = floors.filter((floor) => rooms.some((room) => room.floorId === floor.id));

  const areaOf = (room: RoomItem, kind: "living" | "usable") =>
    room.areaKind === kind ? roomArea(room) : 0;

  const floorTotals = floors.map((floor) => {
    const floorRooms = rooms.filter((room) => room.floorId === floor.id);
    return {
      floor,
      living: floorRooms.reduce((sum, room) => sum + areaOf(room, "living"), 0),
      usable: floorRooms.reduce((sum, room) => sum + areaOf(room, "usable"), 0),
    };
  });

  const totalLiving = floorTotals.reduce((sum, item) => sum + item.living, 0);
  const totalUsable = floorTotals.reduce((sum, item) => sum + item.usable, 0);

  const prefaceBlocks = toPrefaceBlocks(info.prefaceText);

  return (
    <div className="doc-root">
      <PageFrame page={1}>
        <div className="doc-title">
          <div>{DOCUMENT_TITLE_LINE_1}</div>
          <div>{DOCUMENT_TITLE_LINE_2}</div>
          <div>{DOCUMENT_SUBTITLE}</div>
        </div>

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

        {info.objectDescription.trim() ? (
          <div className="doc-text-section">
            <h3>Objektbeschreibung</h3>
            {info.objectDescription
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((part, index) => (
                <p key={index}>{part}</p>
              ))}
          </div>
        ) : null}

        <h2 className="doc-h2 doc-preface-title">{PREFACE_TITLE}</h2>
        <div className="doc-preface">
          {prefaceBlocks.map((block, index) => (
            <p key={index}>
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
          ))}
        </div>
      </PageFrame>

      {usedFloors.map((floor, floorIndex) => {
        const floorRooms = rooms.filter((room) => room.floorId === floor.id);
        const sumLiving = floorRooms.reduce((sum, room) => sum + areaOf(room, "living"), 0);
        const sumUsable = floorRooms.reduce((sum, room) => sum + areaOf(room, "usable"), 0);

        return (
          <PageFrame key={floor.id} page={floorIndex + 2}>
            <h2 className="doc-floor-heading">
              {floorIndex + 1}.&nbsp;&nbsp;{floor.name}
            </h2>
            <table className="doc-table">
              <thead>
                <tr>
                  <th className="col-room">RAUM</th>
                  <th className="col-name">BEZEICHNUNG</th>
                  <th className="col-calc">BERECHNUNG</th>
                  <th className="col-factor">ANRECHNUNGSFAKTOR</th>
                  <th className="col-area">NUTZFLÄCHE</th>
                  <th className="col-area">WOHNFLÄCHE</th>
                </tr>
              </thead>
              <tbody>
                {floorRooms.map((room, roomIndex) => (
                  <tr key={room.id}>
                    <td className="col-room">{String(roomIndex + 1).padStart(2, "0")}</td>
                    <td className="col-name">
                      {nameLines(room.name).map((line, index) => (
                        <span key={index} className="doc-line">
                          {line}
                        </span>
                      ))}
                    </td>
                    <td className="col-calc">
                      {calcLinesFor(room).map((line, index) =>
                        line.section ? (
                          <span key={index} className="calc-section">
                            {line.body}
                          </span>
                        ) : (
                          <span key={index}>
                            {line.deduction && room.deductionNames?.[line.sourceIndex] ? (
                              <span className="calc-line calc-name">
                                {room.deductionNames[line.sourceIndex]}
                              </span>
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
                      {calcLinesFor(room).map((line, index) => (
                        <span key={index}>
                        {line.deduction && !line.section && room.deductionNames?.[line.sourceIndex] ? (
                          <span className="calc-line">{"\u00a0"}</span>
                        ) : null}
                        <span className={line.section ? "calc-section" : "calc-line"}>
                          <span>
                            {index === 0
                              ? room.factor.replace(" ", "")
                              : line.deduction && !line.section
                                ? deductionFactorFor(room.deductionFactors, line.sourceIndex).replace(" ", "")
                                : "\u00a0"}
                          </span>
                        </span>
                        </span>
                      ))}
                    </td>
                    <td
                      className={`col-area${room.areaKind === "usable" ? "" : " doc-cell-muted"}`}
                    >
                      {room.areaKind === "usable" ? formatArea(roomArea(room)) : ""}
                    </td>
                    <td
                      className={`col-area${room.areaKind === "living" ? "" : " doc-cell-muted"}`}
                    >
                      {room.areaKind === "living" ? formatArea(roomArea(room)) : ""}
                    </td>
                  </tr>
                ))}
                <tr className="doc-sum-row">
                  <td colSpan={4}>{floor.name} - Summe Wohnfläche:</td>
                  <td className="col-area doc-cell-muted" />
                  <td className="col-area">{sumLiving > 0 ? formatArea(sumLiving) : ""}</td>
                </tr>
                <tr className="doc-sum-row">
                  <td colSpan={4}>{floor.name} - Summe Nutzfläche:</td>
                  <td className="col-area">{sumUsable > 0 ? formatArea(sumUsable) : ""}</td>
                  <td className="col-area doc-cell-muted" />
                </tr>

              </tbody>
            </table>
          </PageFrame>
        );
      })}

      <PageFrame page={usedFloors.length + 2}>
        <h2 className="doc-summary-heading">Zusammenfassung</h2>
        <table className="doc-table doc-summary-table">
          <thead>
            <tr>
              <th className="col-sum-label">BEZEICHNUNG</th>
              <th className="col-area">NUTZFLÄCHE</th>
              <th className="col-area">WOHNFLÄCHE</th>
            </tr>
          </thead>
          <tbody>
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
          </tbody>
        </table>

        <div className="doc-signoff">
          <p>Berechnung und Aufmaß aufgestellt durch</p>
          <img src={stampSignature.url} className="doc-stamp" alt={COMPANY_NAME} />
          <p>
            {info.footerLocation}, {info.footerDate}
          </p>
        </div>
      </PageFrame>
    </div>
  );
}
