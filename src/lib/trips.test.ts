import assert from "node:assert/strict";
import { test } from "node:test";

import {
  kmFromOdometer,
  matchOrders,
  normalizeAddress,
  purposeFor,
  toCsv,
  tripsOfYear,
  yearSummary,
  type OrderRef,
  type Trip,
} from "./trips";

const order = (p: Partial<OrderRef>): OrderRef => ({
  id: "o",
  address: "",
  object_name: "",
  status: "open",
  invoice_number: null,
  closed_at: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...p,
});
const trip = (p: Partial<Trip>): Trip => ({
  id: "t",
  trip_date: "2026-03-01",
  start_address: "",
  destination: "",
  purpose: "",
  auftrag_id: null,
  km: 0,
  odometer_start: null,
  odometer_end: null,
  note: "",
  ...p,
});

test("normalizeAddress gleicht Straße/Str./strasse an", () => {
  assert.equal(normalizeAddress("An den Birken 1a"), "an den birken 1a");
  assert.equal(normalizeAddress("Müllerstraße 5"), normalizeAddress("Muellerstr. 5"));
  assert.equal(normalizeAddress("Hauptstrasse"), "hauptstr");
});

test("matchOrders findet abgeschlossene Aufträge zuerst", () => {
  const orders = [
    order({
      id: "a",
      address: "Birkenweg 3, 22111 Hamburg",
      status: "open",
      updated_at: "2026-12-01T00:00:00Z",
    }),
    order({
      id: "b",
      address: "An den Birken 1a, 21075 Hamburg",
      status: "closed",
      closed_at: "2026-06-01T00:00:00Z",
    }),
    order({ id: "c", address: "Elbchaussee 10", status: "closed" }),
  ];
  const m = matchOrders("birken", orders, [{ auftrag_id: "b" }, { auftrag_id: "b" }]);
  assert.deepEqual(
    m.map((x) => x.order.id),
    ["b", "a"],
  );
  assert.equal(m[0]!.tripCount, 2);
  assert.deepEqual(
    matchOrders("an den birken", orders).map((x) => x.order.id),
    ["b"],
  );
  assert.deepEqual(matchOrders("bi", orders), []);
});

test("matchOrders: Straße/Str. egal", () => {
  const orders = [order({ id: "x", address: "Müllerstraße 5", status: "closed" })];
  assert.equal(matchOrders("muellerstr", orders).length, 1);
  assert.equal(matchOrders("Müllerstr. 5", orders).length, 1);
});

test("purposeFor nutzt Rechnungsnummer und Objekt", () => {
  assert.equal(
    purposeFor(order({ invoice_number: "RE-26-0016", address: "An den Birken 1a" })),
    "Auftrag RE-26-0016: An den Birken 1a",
  );
  assert.equal(purposeFor(order({ object_name: "EFH Meyer", address: "X" })), "Auftrag: EFH Meyer");
});

test("kmFromOdometer", () => {
  assert.equal(kmFromOdometer(12000, 12042), 42);
  assert.equal(kmFromOdometer(12042, 12000), null);
  assert.equal(kmFromOdometer(null, 5), null);
});

test("yearSummary summiert ohne Rundungsdrift", () => {
  const trips = tripsOfYear(
    [
      trip({ id: "1", trip_date: "2026-01-05", km: 0.1 }),
      trip({ id: "2", trip_date: "2026-01-06", km: 0.2 }),
      trip({ id: "3", trip_date: "2026-12-30", km: 42.5 }),
      trip({ id: "4", trip_date: "2025-12-30", km: 99 }),
    ],
    2026,
  );
  const s = yearSummary(trips, 0.3);
  assert.equal(s.count, 3);
  assert.equal(s.months[0], 0.3);
  assert.equal(s.months[11], 42.5);
  assert.equal(s.total, 42.8);
  assert.equal(s.amount, 12.84);
});

test("toCsv: Semikolon, Dezimalkomma, Anführungszeichen", () => {
  const csv = toCsv(
    [
      trip({
        trip_date: "2026-03-01",
        destination: "Weg 1; Hinterhaus",
        purpose: 'Aufmaß "EG"',
        km: 12.5,
        auftrag_id: "b",
      }),
    ],
    new Map([["b", order({ id: "b", invoice_number: "RE-26-0016" })]]),
  );
  const line = csv.split("\r\n")[1];
  assert.equal(line, '01.03.2026;;"Weg 1; Hinterhaus";"Aufmaß ""EG""";RE-26-0016;12,5;;;');
});
