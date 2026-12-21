import { createFileRoute, Link } from "@tanstack/react-router";
import { Car, Download, Link2, Pencil, Printer, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AppShell, EmptyState, GlassCard, KpiCard, pageHead } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  fmtDateDe,
  fmtKm,
  kmFromOdometer,
  matchOrders,
  MONTHS,
  purposeFor,
  round1,
  toCsv,
  tripsOfYear,
  yearsOf,
  yearSummary,
  type OrderRef,
  type Trip,
} from "@/lib/trips";

export const Route = createFileRoute("/_authenticated/fahrtenbuch")({
  head: () =>
    pageHead(
      "Fahrtenbuch",
      "Dienstfahrten erfassen, Aufträge per Straße zuordnen, Jahressumme für die Steuer.",
    ),
  component: TripsPage,
});

const today = () => new Date().toISOString().slice(0, 10);

interface Draft {
  id: string | null;
  trip_date: string;
  start_address: string;
  destination: string;
  purpose: string;
  auftrag_id: string | null;
  km: string;
  odometer_start: string;
  odometer_end: string;
  note: string;
}

const emptyDraft = (start: string): Draft => ({
  id: null,
  trip_date: today(),
  start_address: start,
  destination: "",
  purpose: "",
  auftrag_id: null,
  km: "",
  odometer_start: "",
  odometer_end: "",
  note: "",
});

/** "12,5" oder "12.5" → 12.5; leer → null */
function parseNum(s: string): number | null {
  const t = s.trim().replace(/\s/g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

function TripsPage() {
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [orders, setOrders] = useState<OrderRef[]>([]);
  const [startDefault, setStartDefault] = useState("");
  const [rate, setRate] = useState(0.3);
  const [year, setYear] = useState(new Date().getFullYear());
  const [draft, setDraft] = useState<Draft>(emptyDraft(""));
  const [showSuggest, setShowSuggest] = useState(false);
  const [saving, setSaving] = useState(false);
  const destRef = useRef<HTMLInputElement>(null);

  async function load() {
    const [t, o, s] = await Promise.all([
      supabase.from("fahrten").select("*").order("trip_date", { ascending: false }),
      supabase
        .from("auftraege")
        .select("id,address,object_name,status,invoice_number,closed_at,updated_at"),
      supabase.from("user_settings").select("trip_start_address, km_rate").maybeSingle(),
    ]);
    if (t.error) toast.error("Fahrten konnten nicht geladen werden.");
    setTrips(((t.data ?? []) as Trip[]).map((x) => ({ ...x, km: Number(x.km) })));
    setOrders((o.data ?? []) as OrderRef[]);
    if (s.data) {
      setStartDefault(s.data.trip_start_address ?? "");
      setRate(Number(s.data.km_rate) || 0.3);
      setDraft((d) =>
        d.id === null && !d.start_address
          ? { ...d, start_address: s.data!.trip_start_address ?? "" }
          : d,
      );
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const yearTrips = useMemo(() => tripsOfYear(trips ?? [], year), [trips, year]);
  const summary = useMemo(() => yearSummary(yearTrips, rate), [yearTrips, rate]);
  const years = useMemo(() => yearsOf(trips ?? [], new Date().getFullYear()), [trips]);
  const suggestions = useMemo(
    () => (draft.auftrag_id ? [] : matchOrders(draft.destination, orders, trips ?? [])),
    [draft.destination, draft.auftrag_id, orders, trips],
  );
  const linked = draft.auftrag_id ? orderMap.get(draft.auftrag_id) : undefined;
  const odoKm = kmFromOdometer(parseNum(draft.odometer_start), parseNum(draft.odometer_end));

  function set<K extends keyof Draft>(k: K, v: Draft[K]) {
    setDraft((d) => ({ ...d, [k]: v }));
  }

  function pick(o: OrderRef) {
    setDraft((d) => ({
      ...d,
      destination: o.address,
      auftrag_id: o.id,
      purpose: d.purpose.trim() ? d.purpose : purposeFor(o),
    }));
    setShowSuggest(false);
  }

  function setOdo(k: "odometer_start" | "odometer_end", v: string) {
    setDraft((d) => {
      const next = { ...d, [k]: v };
      const km = kmFromOdometer(parseNum(next.odometer_start), parseNum(next.odometer_end));
      return km === null ? next : { ...next, km: String(km).replace(".", ",") };
    });
  }

  async function save() {
    const km = parseNum(draft.km);
    if (!draft.trip_date) return void toast.error("Bitte ein Datum eingeben.");
    if (!draft.destination.trim()) return void toast.error("Bitte ein Ziel eingeben.");
    if (km === null || km <= 0) return void toast.error("Bitte die gefahrenen Kilometer eingeben.");
    const row = {
      trip_date: draft.trip_date,
      start_address: draft.start_address.trim(),
      destination: draft.destination.trim(),
      purpose: draft.purpose.trim(),
      auftrag_id: draft.auftrag_id,
      km: round1(km),
      odometer_start: parseNum(draft.odometer_start),
      odometer_end: parseNum(draft.odometer_end),
      note: draft.note.trim(),
      updated_at: new Date().toISOString(),
    };
    setSaving(true);
    const res = draft.id
      ? await supabase.from("fahrten").update(row).eq("id", draft.id)
      : await supabase.from("fahrten").insert(row);
    setSaving(false);
    if (res.error) return void toast.error("Fahrt konnte nicht gespeichert werden.");
    toast.success(draft.id ? "Fahrt geändert." : "Fahrt eingetragen.");
    setYear(Number(row.trip_date.slice(0, 4)));
    setDraft(emptyDraft(startDefault));
    void load();
    destRef.current?.focus();
  }

  function edit(t: Trip) {
    setDraft({
      id: t.id,
      trip_date: t.trip_date,
      start_address: t.start_address,
      destination: t.destination,
      purpose: t.purpose,
      auftrag_id: t.auftrag_id,
      km: String(t.km).replace(".", ","),
      odometer_start: t.odometer_start === null ? "" : String(t.odometer_start),
      odometer_end: t.odometer_end === null ? "" : String(t.odometer_end),
      note: t.note,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function duplicate(t: Trip) {
    edit({ ...t, id: "", trip_date: today(), odometer_start: null, odometer_end: null });
    setDraft((d) => ({ ...d, id: null }));
  }

  async function remove(t: Trip) {
    if (!confirm(`Fahrt vom ${fmtDateDe(t.trip_date)} nach „${t.destination}" löschen?`)) return;
    const { error } = await supabase.from("fahrten").delete().eq("id", t.id);
    if (error) return void toast.error("Löschen fehlgeschlagen.");
    if (draft.id === t.id) setDraft(emptyDraft(startDefault));
    setTrips((s) => s?.filter((x) => x.id !== t.id) ?? null);
  }

  async function saveSettings(p: { trip_start_address?: string; km_rate?: number }) {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { error } = await supabase
      .from("user_settings")
      .upsert({ user_id: auth.user.id, ...p, updated_at: new Date().toISOString() });
    if (error) toast.error("Einstellung konnte nicht gespeichert werden.");
  }

  function exportCsv() {
    const blob = new Blob([toCsv(yearTrips, orderMap)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Fahrtenbuch_${year}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const maxMonth = Math.max(1, ...summary.months);

  return (
    <AppShell
      title="Fahrtenbuch"
      subtitle={
        trips ? `${year} · ${summary.count} Fahrten · ${fmtKm(summary.total)}` : "Wird geladen …"
      }
      actions={
        <>
          <select
            aria-label="Jahr"
            className="h-9 rounded-full border border-border bg-background px-3 text-sm"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={exportCsv}
            disabled={!yearTrips.length}
          >
            <Download className="size-4" /> CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => window.print()}
            disabled={!yearTrips.length}
          >
            <Printer className="size-4" /> Drucken
          </Button>
        </>
      }
    >
      {/* Erfassen */}
      <GlassCard className="mb-6 print:hidden">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="label-caps">{draft.id ? "Fahrt bearbeiten" : "Neue Fahrt"}</p>
          {draft.id ? (
            <Button variant="ghost" size="sm" onClick={() => setDraft(emptyDraft(startDefault))}>
              <X className="size-4" /> Abbrechen
            </Button>
          ) : null}
        </div>
        <div className="grid gap-3 md:grid-cols-12">
          <Field label="Datum" className="md:col-span-2">
            <Input
              type="date"
              value={draft.trip_date}
              onChange={(e) => set("trip_date", e.target.value)}
            />
          </Field>
          <Field label="Start" className="md:col-span-4">
            <Input
              value={draft.start_address}
              placeholder="z. B. Büro, Hamburg"
              onChange={(e) => set("start_address", e.target.value)}
            />
          </Field>
          <Field
            label="Ziel (Straße eingeben – Aufträge werden erkannt)"
            className="relative md:col-span-6"
          >
            <div className="relative">
              <Input
                ref={destRef}
                value={draft.destination}
                placeholder="z. B. An den Birken"
                autoComplete="off"
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, destination: e.target.value, auftrag_id: null }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && suggestions[0]) {
                    e.preventDefault();
                    pick(suggestions[0].order);
                  }
                }}
              />
              {showSuggest && suggestions.length ? (
                <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg">
                  {suggestions.map(({ order: o, tripCount }) => (
                    <li key={o.id}>
                      <button
                        type="button"
                        className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(o)}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {o.address || "ohne Adresse"}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[o.invoice_number, o.object_name].filter(Boolean).join(" · ") ||
                              "Testauftrag"}
                            {tripCount ? ` · schon ${tripCount}× gefahren` : ""}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${o.status === "closed" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                        >
                          {o.status === "closed" ? "abgeschlossen" : "offen"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {linked ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Link2 className="size-3.5" /> Verknüpft mit{" "}
                {linked.invoice_number ?? "Testauftrag"} (
                {linked.status === "closed" ? "abgeschlossen" : "offen"})
                <button
                  type="button"
                  className="ml-1 underline underline-offset-2 hover:text-foreground"
                  onClick={() => set("auftrag_id", null)}
                >
                  lösen
                </button>
              </p>
            ) : null}
          </Field>
          <Field label="Zweck der Fahrt" className="md:col-span-6">
            <Input
              value={draft.purpose}
              placeholder="z. B. Aufmaß vor Ort"
              onChange={(e) => set("purpose", e.target.value)}
            />
          </Field>
          <Field label="km-Stand Beginn" className="md:col-span-2">
            <Input
              inputMode="numeric"
              value={draft.odometer_start}
              placeholder="optional"
              onChange={(e) => setOdo("odometer_start", e.target.value)}
            />
          </Field>
          <Field label="km-Stand Ende" className="md:col-span-2">
            <Input
              inputMode="numeric"
              value={draft.odometer_end}
              placeholder="optional"
              onChange={(e) => setOdo("odometer_end", e.target.value)}
            />
          </Field>
          <Field label="Gefahrene km" className="md:col-span-2">
            <div className="flex gap-1">
              <Input
                inputMode="decimal"
                value={draft.km}
                placeholder="0,0"
                readOnly={odoKm !== null}
                onChange={(e) => set("km", e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void save();
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0 px-2 text-xs"
                title="Hin- und Rückfahrt: km verdoppeln"
                disabled={odoKm !== null || parseNum(draft.km) === null}
                onClick={() =>
                  set("km", String(round1((parseNum(draft.km) ?? 0) * 2)).replace(".", ","))
                }
              >
                ×2
              </Button>
            </div>
          </Field>
          <Field label="Notiz" className="md:col-span-9">
            <Input
              value={draft.note}
              placeholder="optional, z. B. Umweg wegen Baustelle"
              onChange={(e) => set("note", e.target.value)}
            />
          </Field>
          <div className="flex items-end md:col-span-3">
            <Button className="w-full rounded-full" onClick={() => void save()} disabled={saving}>
              {draft.id ? "Änderung speichern" : "Fahrt eintragen"}
            </Button>
          </div>
        </div>
      </GlassCard>

      {/* Jahresübersicht */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3 print:hidden">
        <KpiCard
          label={`Kilometer ${year}`}
          value={fmtKm(summary.total)}
          hint={`${summary.count} Fahrten`}
        />
        <KpiCard
          label="Kilometerpauschale"
          value={eur(summary.amount)}
          hint={`${fmtKm(summary.total)} × ${rate.toLocaleString("de-DE", { minimumFractionDigits: 2 })} €`}
        />
        <div className="glass p-5">
          <p className="label-caps mb-3">km je Monat</p>
          <div className="flex h-16 items-end gap-1" aria-label="Kilometer je Monat">
            {summary.months.map((m, i) => (
              <div
                key={i}
                className="flex flex-1 flex-col items-center gap-1"
                title={`${MONTHS[i]}: ${fmtKm(m)}`}
              >
                <div
                  className="w-full rounded-sm bg-primary/80"
                  style={{
                    height: `${Math.max(m ? 4 : 1, (m / maxMonth) * 48)}px`,
                    opacity: m ? 1 : 0.15,
                  }}
                />
                <span className="text-[9px] text-muted-foreground">{MONTHS[i]!.slice(0, 1)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Druckkopf */}
      <div className="mb-4 hidden print:block">
        <h2 className="text-xl font-semibold">Fahrtenbuch {year}</h2>
        <p className="text-sm">
          NOVIKOV | PLAN &amp; MAß · {summary.count} Fahrten · {fmtKm(summary.total)} · Pauschale{" "}
          {rate.toLocaleString("de-DE", { minimumFractionDigits: 2 })} €/km = {eur(summary.amount)}
        </p>
      </div>

      {trips && yearTrips.length === 0 ? (
        <EmptyState
          title={`Noch keine Fahrten in ${year}`}
          description="Tragen Sie oben Ihre erste Fahrt ein. Beim Ziel genügt der Straßenname, passende Aufträge werden vorgeschlagen."
        />
      ) : (
        <GlassCard className="overflow-x-auto p-0 print:overflow-visible print:border-0 print:shadow-none">
          <table className="w-full text-sm">
            <thead className="text-left">
              <tr className="border-b border-border">
                {["Datum", "Start", "Ziel", "Zweck", "Auftrag", "km", ""].map((h, i) => (
                  <th
                    key={i}
                    className={`label-caps px-4 py-3 ${i === 5 ? "text-right" : ""} ${i === 6 ? "print:hidden" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {yearTrips.map((t) => {
                const o = t.auftrag_id ? orderMap.get(t.auftrag_id) : undefined;
                return (
                  <tr
                    key={t.id}
                    className={`border-b border-border/60 last:border-0 hover:bg-accent/40 ${draft.id === t.id ? "bg-accent/60" : ""}`}
                  >
                    <td className="num whitespace-nowrap px-4 py-3">{fmtDateDe(t.trip_date)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{t.start_address}</td>
                    <td className="px-4 py-3 font-medium">
                      {t.destination}
                      {t.note ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {t.note}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{t.purpose}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      {o ? (
                        <Link
                          to="/auftrag/$id"
                          params={{ id: o.id }}
                          className="font-mono hover:underline"
                        >
                          {o.invoice_number ?? "Test"}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="num whitespace-nowrap px-4 py-3 text-right font-medium">
                      {fmtKm(t.km)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3 text-right print:hidden">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Bearbeiten"
                        onClick={() => edit(t)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Als neue Fahrt übernehmen"
                        onClick={() => duplicate(t)}
                      >
                        <Car className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Löschen"
                        className="text-destructive"
                        onClick={() => void remove(t)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {yearTrips.length ? (
              <tfoot>
                <tr className="border-t border-border font-semibold">
                  <td className="px-4 py-3" colSpan={5}>
                    Summe {year}
                  </td>
                  <td className="num whitespace-nowrap px-4 py-3 text-right">
                    {fmtKm(summary.total)}
                  </td>
                  <td className="print:hidden" />
                </tr>
              </tfoot>
            ) : null}
          </table>
        </GlassCard>
      )}

      {/* Voreinstellungen */}
      <GlassCard className="mt-6 print:hidden">
        <p className="label-caps mb-3">Voreinstellungen</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Field label="Start-Adresse für neue Fahrten">
            <Input
              defaultValue={startDefault}
              key={startDefault}
              placeholder="z. B. Büro, Musterstraße 1, Hamburg"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v === startDefault) return;
                setStartDefault(v);
                if (!draft.id && !draft.start_address) set("start_address", v);
                void saveSettings({ trip_start_address: v });
              }}
            />
          </Field>
          <Field label="Pauschale je km (€)">
            <Input
              inputMode="decimal"
              defaultValue={rate.toLocaleString("de-DE", { minimumFractionDigits: 2 })}
              key={rate}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (v === null || v < 0 || v === rate) return;
                setRate(v);
                void saveSettings({ km_rate: v });
              }}
            />
          </Field>
        </div>
      </GlassCard>
    </AppShell>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}
