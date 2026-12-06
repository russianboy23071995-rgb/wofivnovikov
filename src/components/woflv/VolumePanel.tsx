/** Bearbeitungsfenster: optionale Berechnung des umbauten Raums (nach der Wohnflächenberechnung). */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseNumber } from "@/lib/woflv/area";
import type { VolumeCalc, VolumeRoof, VolumeStorey } from "@/lib/woflv/types";
import {
  computeVolume,
  defaultVolume,
  DEFAULT_SLAB,
  formatDegree,
  formatVolumeMeasure,
  formatVolumeNumber as f2,
  newVolumeId,
} from "@/lib/woflv/volume";

/** Zahlenfeld mit deutscher Schreibweise; leer = 0 (bzw. null bei `nullable`). */
function NumField({
  value,
  onChange,
  className = "",
  placeholder,
  nullable,
  label,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  className?: string;
  placeholder?: string;
  nullable?: boolean;
  label: string;
}) {
  const show = (v: number | null | undefined) =>
    v === null || v === undefined || v === 0 ? "" : formatVolumeMeasure(v);
  const [text, setText] = useState(show(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText(show(value));
  }, [value, focus]);
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      className={`h-8 px-2 text-right tabular-nums ${className}`}
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onChange={(event) => {
        setText(event.target.value);
        const t = event.target.value.trim();
        if (!t) return onChange(nullable ? null : 0);
        const n = parseNumber(t);
        if (Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

interface Props {
  volume: VolumeCalc | undefined;
  /** Geschossnamen der Wohnflächenberechnung (Vorgabe beim ersten Einschalten) */
  floorNames: string[];
  onChange: (volume: VolumeCalc) => void;
}

export function VolumePanel({ volume, floorNames, onChange }: Props) {
  const [open, setOpen] = useState(!!volume?.enabled);
  const enabled = !!volume?.enabled;
  const result = volume && enabled ? computeVolume(volume) : null;

  const setStorey = (id: string, patch: Partial<VolumeStorey>) =>
    onChange({
      ...volume!,
      storeys: volume!.storeys.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  const setRoof = (patch: Partial<VolumeRoof>) =>
    onChange({ ...volume!, roof: { ...volume!.roof, ...patch } });

  const toggle = (on: boolean) => {
    if (on && !volume) onChange(defaultVolume(floorNames));
    else if (volume) onChange({ ...volume, enabled: on });
    if (on) setOpen(true);
  };

  const label = "text-[11px] text-muted-foreground";
  const roof = volume?.roof;

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex w-full items-center gap-3 px-4 py-2.5">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={enabled}
            onChange={(event) => toggle(event.target.checked)}
          />
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Umbauter Raum (optional)
          </span>
        </label>
        <span className="truncate text-xs text-muted-foreground">
          {enabled && result
            ? `${f2(result.total)} m³ · erscheint im PDF nach der Wohnflächenberechnung`
            : "nicht im PDF"}
        </span>
        {enabled ? (
          <button
            type="button"
            className="ml-auto text-xs text-muted-foreground"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Umbauter Raum zuklappen" : "Umbauter Raum aufklappen"}
          >
            {open ? "▲" : "▼"}
          </button>
        ) : null}
      </div>

      {enabled && open && volume && result ? (
        <div className="space-y-4 border-t border-border p-4 text-sm">
          <p className="text-xs text-muted-foreground">
            In Anlehnung an DIN 277 (1950), vereinfacht: je Geschoss Außenmaße × Geschosshöhe
            (lichte Höhe + Decke), dazu der Dachraum – nicht ausgebaut zu einem Drittel. Maße in m,
            halbe Zentimeter als 8,755.
          </p>

          {/* Geschosse */}
          <div className="space-y-3">
            {volume.storeys.map((storey, si) => {
              const r = result.storeys[si]!;
              return (
                <div key={storey.id} className="rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[10rem] flex-1">
                      <div className={label}>Geschoss</div>
                      <Input
                        className="h-8"
                        value={storey.name}
                        onChange={(event) => setStorey(storey.id, { name: event.target.value })}
                      />
                    </div>
                    <div className="w-24">
                      <div className={label}>lichte Höhe</div>
                      <NumField
                        label={`${storey.name} lichte Höhe`}
                        value={storey.clearHeight}
                        onChange={(v) => setStorey(storey.id, { clearHeight: v ?? 0 })}
                      />
                    </div>
                    <div className="w-24">
                      <div className={label}>+ Decke</div>
                      <NumField
                        label={`${storey.name} Decke`}
                        value={storey.slab}
                        placeholder={f2(DEFAULT_SLAB)}
                        onChange={(v) => setStorey(storey.id, { slab: v ?? 0 })}
                      />
                    </div>
                    <div className="w-24 pb-1.5 text-right text-xs tabular-nums text-muted-foreground">
                      = {f2(r.height)} m
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${storey.name} entfernen`}
                      onClick={() =>
                        onChange({
                          ...volume,
                          storeys: volume.storeys.filter((s) => s.id !== storey.id),
                        })
                      }
                    >
                      −
                    </Button>
                  </div>

                  <div className="mt-2 space-y-1">
                    {storey.parts.map((part, pi) => (
                      <div key={part.id} className="flex items-center gap-2">
                        <span className="w-5 text-center text-xs font-semibold text-muted-foreground">
                          {pi + 1}
                        </span>
                        <Input
                          className="h-8 min-w-0 flex-1"
                          value={part.name}
                          aria-label="Bezeichnung"
                          onChange={(event) =>
                            setStorey(storey.id, {
                              parts: storey.parts.map((p) =>
                                p.id === part.id ? { ...p, name: event.target.value } : p,
                              ),
                            })
                          }
                        />
                        <NumField
                          className="w-24"
                          label="Länge a"
                          placeholder="a"
                          value={part.a}
                          onChange={(v) =>
                            setStorey(storey.id, {
                              parts: storey.parts.map((p) =>
                                p.id === part.id ? { ...p, a: v ?? 0 } : p,
                              ),
                            })
                          }
                        />
                        <span className="text-muted-foreground">×</span>
                        <NumField
                          className="w-24"
                          label="Breite b"
                          placeholder="b"
                          value={part.b}
                          onChange={(v) =>
                            setStorey(storey.id, {
                              parts: storey.parts.map((p) =>
                                p.id === part.id ? { ...p, b: v ?? 0 } : p,
                              ),
                            })
                          }
                        />
                        <span className="w-24 text-right text-xs tabular-nums">
                          {f2(r.parts[pi]!.area)} m²
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          aria-label="Rechteck entfernen"
                          disabled={storey.parts.length <= 1}
                          onClick={() =>
                            setStorey(storey.id, {
                              parts: storey.parts.filter((p) => p.id !== part.id),
                            })
                          }
                        >
                          −
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7"
                      onClick={() =>
                        setStorey(storey.id, {
                          parts: [
                            ...storey.parts,
                            {
                              id: newVolumeId("pt"),
                              name: `Teil ${storey.parts.length + 1}`,
                              a: 0,
                              b: 0,
                            },
                          ],
                        })
                      }
                    >
                      + Rechteck
                    </Button>
                    <span className="tabular-nums">
                      {f2(r.area)} m² × {f2(r.height)} m = <b>{f2(r.volume)} m³</b>
                    </span>
                  </div>
                </div>
              );
            })}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...volume,
                  storeys: [
                    ...volume.storeys,
                    {
                      id: newVolumeId("st"),
                      name: "Geschoss",
                      clearHeight: 2.5,
                      slab: DEFAULT_SLAB,
                      parts: [{ id: newVolumeId("pt"), name: "Teil 1", a: 0, b: 0 }],
                    },
                  ],
                })
              }
            >
              + Geschoss
            </Button>
          </div>

          {/* Dach */}
          {roof ? (
            <div className="rounded-md border border-border p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-40">
                  <div className={label}>Dachraum</div>
                  <select
                    className="h-8 w-full rounded-md border border-input bg-card px-2 text-sm"
                    value={roof.kind}
                    onChange={(event) =>
                      setRoof({ kind: event.target.value as VolumeRoof["kind"] })
                    }
                  >
                    <option value="none">keiner (Flachdach)</option>
                    <option value="gable">Satteldach</option>
                    <option value="hip">Walmdach</option>
                  </select>
                </div>
                {roof.kind !== "none" ? (
                  <>
                    <div className="w-24">
                      <div className={label}>Länge (First)</div>
                      <NumField
                        label="Traufe Länge"
                        value={roof.length}
                        onChange={(v) => setRoof({ length: v ?? 0 })}
                      />
                    </div>
                    <div className="w-24">
                      <div className={label}>Breite</div>
                      <NumField
                        label="Traufe Breite"
                        value={roof.width}
                        onChange={(v) => setRoof({ width: v ?? 0 })}
                      />
                    </div>
                    {roof.kind === "hip" ? (
                      <div className="w-24">
                        <div className={label}>Firstlänge</div>
                        <NumField
                          label="Firstlänge"
                          value={roof.ridge}
                          onChange={(v) => setRoof({ ridge: v ?? 0 })}
                        />
                      </div>
                    ) : null}
                    <div className="w-24">
                      <div className={label}>Neigung lang °</div>
                      <NumField
                        label="Dachneigung"
                        value={roof.pitch}
                        onChange={(v) => setRoof({ pitch: v ?? 0 })}
                      />
                    </div>
                    {roof.kind === "hip" ? (
                      <div className="w-24">
                        <div className={label}>Neigung Walm °</div>
                        <NumField
                          label="Neigung der Walmflächen"
                          value={roof.hipPitch}
                          onChange={(v) => setRoof({ hipPitch: v ?? 0 })}
                        />
                      </div>
                    ) : null}
                    <div className="w-28">
                      <div className={label}>Firsthöhe (opt.)</div>
                      <NumField
                        label="Firsthöhe von Hand"
                        nullable
                        placeholder={
                          result.roof && result.roof.heightFromPitch ? f2(result.roof.height) : ""
                        }
                        value={roof.ridgeHeight}
                        onChange={(v) => setRoof({ ridgeHeight: v })}
                      />
                    </div>
                    <div className="w-24">
                      <div className={label}>Kniestock</div>
                      <NumField
                        label="Kniestock"
                        value={roof.kneeWall}
                        onChange={(v) => setRoof({ kneeWall: v ?? 0 })}
                      />
                    </div>
                    <label className="flex h-8 items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={roof.developed}
                        onChange={(event) => setRoof({ developed: event.target.checked })}
                      />
                      ausgebaut (voll anrechnen)
                    </label>
                  </>
                ) : null}
              </div>
              {result.roof ? (
                <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                  <span>
                    Firsthöhe {f2(result.roof.height)} m
                    {result.roof.heightSource === "manual"
                      ? " (von Hand)"
                      : result.roof.heightSource === "hip"
                        ? " (aus Firstlänge und Walmneigung)"
                        : " (aus Neigung der langen Seiten)"}
                    {result.roof.longPitch && result.roof.heightSource !== "long"
                      ? ` · lange Seiten ${formatDegree(result.roof.longPitch, 1)}`
                      : ""}
                    {result.roof.hipPitch && result.roof.heightSource !== "hip"
                      ? ` · Walmflächen ${formatDegree(result.roof.hipPitch, 1)}`
                      : ""}
                  </span>
                  <span className="text-foreground">
                    {f2(result.roof.volume)} m³ × {roof.developed ? "1" : "1/3"} ={" "}
                    <b>{f2(result.roof.counted)} m³</b>
                  </span>
                </div>
              ) : null}
              {result.roof?.warnings.length ? (
                <ul className="mt-1 list-disc pl-5 text-xs text-amber-700">
                  {result.roof.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div>
            <div className={label}>Hinweis im PDF (optional)</div>
            <Textarea
              rows={2}
              value={volume.note ?? ""}
              placeholder="z. B. Außenmaße laut Bestandsplan; Deckenstärken angenommen."
              onChange={(event) => onChange({ ...volume, note: event.target.value })}
            />
          </div>

          {result.problems.length > 0 ? (
            <ul className="list-disc pl-5 text-xs text-destructive">
              {result.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : null}

          <div className="flex justify-end text-sm font-semibold tabular-nums">
            Umbauter Raum gesamt: {f2(result.total)} m³
          </div>
        </div>
      ) : null}
    </div>
  );
}
