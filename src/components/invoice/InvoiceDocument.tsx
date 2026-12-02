import logo from "@/assets/inv_logo.png.asset.json";
import watermark from "@/assets/inv_watermark.png.asset.json";
import stamp from "@/assets/stamp_signature.png.asset.json";
import { computeTotals, eur, num, positionTotal, type Invoice } from "@/lib/invoice/invoice";

export function InvoiceDocument({ invoice, invoiceNumber, mode = "invoice" }: { invoice: Invoice; invoiceNumber: string; mode?: "invoice" | "offer" }) {
  const offer = mode === "offer";
  const docName = offer ? "Angebot" : "Rechnung";
  const t = computeTotals(invoice);
  let pos = 0;
  const discountText =
    invoice.discountType === "percent"
      ? `abz. ${invoice.discountLabel} (${num(invoice.discountValue)}%)`
      : `abz. ${invoice.discountLabel}`;

  return (
    <div className="doc-root">
      <div className="doc-page inv-page">
        <img src={watermark.url} alt="" className="inv-watermark" />
        <img src={logo.url} alt="NOVIKOV | PLAN & MAß" className="inv-logo" />

        <div className="inv-top">
          <div className="inv-left">
            <div className="inv-sender">NOVIKOV | PLAN &amp; MAß – Kieler Straße 601d – 22525 Hamburg</div>
            <div className="inv-recipient">
              {invoice.recipientName ? <div>{invoice.recipientName}</div> : null}
              {invoice.recipientAddress.split("\n").map((l, i) => (
                <div key={i}>{l || "\u00a0"}</div>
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

        <div className="inv-subject-row">
          <div className="inv-subject">Betreff: {docName} {invoiceNumber}</div>
          <table className="inv-meta">
            <tbody>
              <tr><td>{offer ? "Angebotsdatum:" : "Rechnungsdatum:"}</td><td>{invoice.invoiceDate}</td></tr>
              <tr><td>Kundennummer:</td><td>{invoice.customerNumber}</td></tr>
              <tr><td>{offer ? "Angebotsnummer:" : "Rechnungsnummer:"}</td><td>{invoiceNumber}</td></tr>
            </tbody>
          </table>
        </div>

        <p className="inv-intro">{offer ? "gerne unterbreite ich Ihnen für die angefragten Leistungen folgendes Angebot:" : "für die durchgeführten Leistungen ergeben sich folgenden Positionen:"}</p>

        <table className="inv-table">
          <thead>
            <tr>
              <th className="c-pos">Pos.</th>
              <th className="c-qty">Menge</th>
              <th>Bezeichnung</th>
              <th className="c-num">Einzelpreis</th>
              <th className="c-num">Gesamtpreis</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((it) => {
              if (it.kind === "text")
                return (
                  <tr key={it.id} className="inv-text-row">
                    <td /><td />
                    <td colSpan={3}>{it.title}</td>
                  </tr>
                );
              pos += 1;
              return (
                <tr key={it.id}>
                  <td className="c-pos">{pos}</td>
                  <td className="c-qty">{num(it.quantity)} {it.unit}</td>
                  <td>{it.title}{it.optional ? " (Optional)" : ""}</td>
                  <td className="c-num">{eur(it.unitPrice)}</td>
                  <td className="c-num">{positionTotal(it) === null ? "" : eur(positionTotal(it) ?? 0)}</td>
                </tr>
              );
            })}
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
          </tbody>
        </table>

        <p className="inv-pay">
          {offer
            ? `Dieses Angebot ist ${invoice.paymentDays} Tage gültig. Über Ihre Auftragserteilung würde ich mich sehr freuen.`
            : `Ich bitte um Ausgleich des Rechnungsbetrags innerhalb von ${invoice.paymentDays} Tagen auf die unten aufgeführte Bankverbindung.`}
        </p>

        <div className="inv-sign">
          <p>Mit freundlichen Grüßen</p>
          <img src={stamp.url} alt="Stempel und Unterschrift" className="inv-stamp" />
          <p>Christoph Novikov</p>
        </div>

        <div className="inv-footer">
          <div>NOVIKOV | PLAN &amp; MAß<br />Inh. Christoph Novikov<br />Kieler Straße 601d<br />22525 Hamburg</div>
          <div>N26<br />IBAN: DE28 1001 1001 2045 6709 16<br />BIC: NTSBDEB1XXX<br />Konto Inh.: Christoph Novikov</div>
          <div className="r">Steuer-Nr.: 45/173/04226<br />Finanzamt Hamburg Eimsbüttel</div>
        </div>
      </div>
    </div>
  );
}
