import logo from "@/assets/inv_logo.png.asset.json";
import watermark from "@/assets/inv_watermark.png.asset.json";
import stamp from "@/assets/stamp_signature.png.asset.json";
import { Paginated, type DocBlock } from "@/components/doc/Paginated";
import {
  computeTotals,
  eur,
  num,
  optionalTotal,
  positionTotal,
  toNoteBlocks,
  type Invoice,
} from "@/lib/invoice/invoice";

export function InvoiceDocument({ invoice, invoiceNumber, mode = "invoice" }: { invoice: Invoice; invoiceNumber: string; mode?: "invoice" | "offer" }) {
  const offer = mode === "offer";
  const docName = offer ? "Angebot" : "Rechnung";
  const t = computeTotals(invoice);
  const discountText =
    invoice.discountType === "percent"
      ? `abz. ${invoice.discountLabel} (${num(invoice.discountValue)}%)`
      : `abz. ${invoice.discountLabel}`;

  const blocks: DocBlock[] = [];

  blocks.push({
    key: "top",
    node: (
      <div className="inv-top">
        <div className="inv-left">
          <div className="inv-sender">NOVIKOV | PLAN &amp; MAß – Kieler Straße 601d – 22525 Hamburg</div>
          <div className="inv-recipient">
            {invoice.recipientName ? <div>{invoice.recipientName}</div> : null}
            {invoice.recipientAddress.split("\n").map((l, i) => (
              <div key={i}>{l || " "}</div>
            ))}
          </div>
        </div>
        <div className="inv-contact">
          <div className="inv-bold">Kontakt:</div>
          <div>NOVIKOV | PLAN &amp; Maß</div>
          <div>Christoph Novikov</div>
          <div>Kieler Straße 601d</div>
          <div>22525 Hamburg</div>
          <div className="inv-gap">Tel: 0172 14 29 59 2</div>
          <div>E-Mail:&nbsp; info@novikov-plan-mass.de</div>
          <div>Web:&nbsp;&nbsp;&nbsp; www.novikov-plan-mass.de</div>
        </div>
      </div>
    ),
  });

  blocks.push({
    key: "subject",
    keepWithNext: true,
    node: (
      <div className="inv-subject-row">
        <div>
          <div className="inv-subject">Betreff: {docName} {invoiceNumber}</div>
          {invoice.subjectLine?.trim() ? <div className="inv-subject-line">{invoice.subjectLine}</div> : null}
        </div>
        <table className="inv-meta">
          <tbody>
            <tr><td>{offer ? "Angebotsdatum:" : "Rechnungsdatum:"}</td><td>{invoice.invoiceDate}</td></tr>
            <tr><td>Kundennummer:</td><td>{invoice.customerNumber}</td></tr>
            <tr><td>{offer ? "Angebotsnummer:" : "Rechnungsnummer:"}</td><td>{invoiceNumber}</td></tr>
            {!offer && invoice.offerRef?.trim() ? <tr><td>Ihr Auftrag:</td><td>{invoice.offerRef}</td></tr> : null}
          </tbody>
        </table>
      </div>
    ),
  });

  blocks.push({
    key: "intro",
    keepWithNext: true,
    node: (
      <p className="inv-intro">
        {offer
          ? "gerne unterbreite ich Ihnen für die angefragten Leistungen folgendes Angebot:"
          : "für die durchgeführten Leistungen ergeben sich folgenden Positionen:"}
      </p>
    ),
  });

  let pos = 0;
  invoice.items.forEach((it, idx) => {
    const next = invoice.items[idx + 1];
    const isLast = idx === invoice.items.length - 1;
    if (it.kind === "text") {
      blocks.push({
        key: `item-${it.id}`,
        table: "items",
        keepWithNext: isLast,
        node: (
          <tr className="inv-text-row">
            <td /><td />
            <td colSpan={3}>{it.title}</td>
          </tr>
        ),
      });
      return;
    }
    pos += 1;
    const opt = optionalTotal(it);
    blocks.push({
      key: `item-${it.id}`,
      table: "items",
      // Position bleibt mit ihrer Erläuterung zusammen, letzte Position mit der Summe.
      keepWithNext: isLast || next?.kind === "text",
      node: (
        <tr className={it.optional ? "inv-optional" : undefined}>
          <td className="c-pos">{pos}</td>
          <td className="c-qty">{num(it.quantity)} {it.unit}</td>
          <td className="c-title">
            {it.title}
            {it.optional ? <div className="inv-optional-note">Eventualposition – nicht im Gesamtbetrag enthalten</div> : null}
          </td>
          <td className="c-num">{eur(it.unitPrice)}</td>
          <td className="c-num">
            {positionTotal(it) !== null ? eur(positionTotal(it) ?? 0) : opt !== null ? `(${eur(opt)})` : ""}
          </td>
        </tr>
      ),
    });
  });

  blocks.push({
    key: "sums",
    table: "items",
    keepWithNext: true,
    node: (
      <>
        {t.discount > 0 ? (
          <>
            <tr className="inv-sum first"><td colSpan={4}>Zwischensumme</td><td className="c-num">{eur(t.subtotal)}</td></tr>
            <tr className="inv-sum it"><td colSpan={4}>{discountText}</td><td className="c-num">{eur(t.discount)}</td></tr>
            <tr className="inv-sum it"><td colSpan={4}>Nettosumme neu</td><td className="c-num">{eur(t.net)}</td></tr>
          </>
        ) : (
          <tr className="inv-sum first"><td colSpan={4}>Nettosumme</td><td className="c-num">{eur(t.net)}</td></tr>
        )}
        <tr className="inv-sum it"><td colSpan={4}>{num(invoice.vatRate)}% MwSt.</td><td className="c-num">{eur(t.vat)}</td></tr>
        <tr className="inv-total"><td colSpan={4}>Gesamtbetrag</td><td className="c-num">{eur(t.total)}</td></tr>
      </>
    ),
  });

  blocks.push({
    key: "pay",
    keepWithNext: true,
    node: (
      <p className="inv-pay">
        {offer
          ? `Dieses Angebot ist ${invoice.paymentDays} Tage gültig. Über Ihre Auftragserteilung würde ich mich sehr freuen.`
          : `Ich bitte um Ausgleich des Rechnungsbetrags innerhalb von ${invoice.paymentDays} Tagen auf die unten aufgeführte Bankverbindung.`}
        {toNoteBlocks(invoice.notes).length > 0 && invoice.notesOnNewPage !== false
          ? " Bitte beachten Sie die Anmerkungen auf der folgenden Seite."
          : ""}
      </p>
    ),
  });

  blocks.push({
    key: "sign",
    node: (
      <div className="inv-sign">
        <p>Mit freundlichen Grüßen</p>
        <img src={stamp.url} alt="Stempel und Unterschrift" className="inv-stamp" />
        <p>Christoph Novikov</p>
      </div>
    ),
  });

  toNoteBlocks(invoice.notes).forEach((note, idx) => {
    blocks.push({
      key: `note-${idx}`,
      breakBefore: idx === 0 && invoice.notesOnNewPage !== false,
      keepWithNext: note.kind === "title" && !note.body,
      node:
        note.kind === "title" ? (
          <div className="inv-note-title">
            <h3>{note.title}</h3>
            {note.body ? <p>{note.body}</p> : null}
          </div>
        ) : (
          <p className="inv-note">
            {note.title ? <strong>{note.title}<br /></strong> : null}
            {note.body}
          </p>
        ),
    });
  });

  return (
    <div className="doc-root">
      <Paginated
        blocks={blocks}
        tables={{
          items: {
            className: "inv-table",
            head: (
              <tr>
                <th className="c-pos">Pos.</th>
                <th className="c-qty">Menge</th>
                <th>Bezeichnung</th>
                <th className="c-num">Einzelpreis</th>
                <th className="c-num">Gesamtpreis</th>
              </tr>
            ),
          },
        }}
        renderPage={(body, pageIndex, pageCount) => (
          <div className="doc-page inv-page">
            <img src={watermark.url} alt="" className="inv-watermark" />
            <img src={logo.url} alt="NOVIKOV | PLAN & MAß" className="inv-logo" />
            {pageIndex > 0 ? (
              <div className="inv-cont">
                {docName} {invoiceNumber} · {invoice.invoiceDate}
              </div>
            ) : null}
            <div className="doc-page-body inv-body" data-page-body>
              {body}
            </div>
            {pageCount > 1 ? <div className="inv-pageno">Seite {pageIndex + 1} von {pageCount}</div> : null}
            <div className="inv-footer">
              <div>NOVIKOV | PLAN &amp; MAß<br />Inh. Christoph Novikov<br />Kieler Straße 601d<br />22525 Hamburg</div>
              <div>N26<br />IBAN: DE28 1001 1001 2045 6709 16<br />BIC: NTSBDEB1XXX<br />Konto Inh.: Christoph Novikov</div>
              <div className="r">Steuer-Nr.: 45/173/04226<br />Finanzamt Hamburg Eimsbüttel</div>
            </div>
          </div>
        )}
      />
    </div>
  );
}
