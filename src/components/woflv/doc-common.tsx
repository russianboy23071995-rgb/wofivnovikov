/** Gemeinsame Teile der Berechnungsdokumente: Seitenrahmen (Kopf/Fuß) und Deckblatt mit Vorbemerkungen. */
import type { ReactNode } from "react";
import logoIcon from "@/assets/logo_icon.png.asset.json";
import stampUrl from "@/assets/stempel.png";
import signatureUrl from "@/assets/unterschrift.svg";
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
import { toPrefaceBlocks } from "@/lib/woflv/format";
import type { DocBlock } from "@/components/doc/Paginated";
import type { ObjectInfo } from "@/lib/woflv/types";

/** Stempel mit Unterschrift; die Unterschrift liegt wie im Original schräg über dem Stempel. */
export function StampWithSignature({ alt }: { alt: string }) {
  return (
    <span className="doc-stamp-wrap">
      <img src={stampUrl} className="doc-stamp" alt={alt} />
      <img src={signatureUrl} className="doc-signature" alt="Unterschrift Christoph Novikov" />
    </span>
  );
}

export function PageFrame({ page, children }: { page: number; children: ReactNode }) {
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

/** Deckblatt: Titel, Objekt, Objektbeschreibung, Vorbemerkungen. */
export function coverBlocks(info: ObjectInfo): DocBlock[] {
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
  return blocks;
}
