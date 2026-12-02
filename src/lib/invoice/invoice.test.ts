import { test } from "node:test";
import { strict as assert } from "node:assert";
import { computeTotals, emptyInvoice, normalizeInvoice, positionTotal, type InvoiceItem } from "./invoice";

const regular: InvoiceItem = { id: "regular", kind: "position", quantity: 2, unit: "St.", title: "Berechnung", unitPrice: 100 };
const optional: InvoiceItem = { ...regular, id: "optional", quantity: 3, unitPrice: 50, optional: true };

test("optional positions have no total price but retain their unit price", () => {
  assert.equal(positionTotal(optional), null);
  assert.equal(optional.unitPrice, 50);
  assert.equal(positionTotal(regular), 200);
});

test("optional positions do not contribute to subtotal, discount, VAT or grand total", () => {
  const invoice = { ...emptyInvoice(null), items: [regular, optional], discountType: "percent" as const, discountValue: 10 };
  assert.deepEqual(computeTotals(invoice), { subtotal: 200, discount: 20, net: 180, vat: 34.2, total: 214.2 });
  assert.equal(computeTotals({ ...invoice, items: [optional] }).total, 0);
  assert.equal(computeTotals({ ...invoice, items: [{ ...optional, optional: false }] }).subtotal, 150);
});

test("optional selection survives saved document normalization", () => {
  const saved = JSON.parse(JSON.stringify({ ...emptyInvoice(null), items: [optional] }));
  const restored = normalizeInvoice(saved, null);
  assert.equal(restored.items[0]?.optional, true);
  assert.equal(computeTotals(restored).total, 0);
});